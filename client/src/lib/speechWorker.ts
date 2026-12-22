import { TtsSession, WASM_BASE } from "@mintplex-labs/piper-tts-web";

const MALE_PIPER_VOICE = "pt_BR-faber-medium";
const ONNX_WASM_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const VOICE_PITCH_FACTOR = 0.88;

type WorkerInboundMessage =
  | { type: "init" }
  | { type: "synthesize"; id: number; text: string };

type WorkerOutboundMessage =
  | { type: "ready" }
  | { type: "audio"; id: number; wavBuffer: ArrayBuffer }
  | { type: "error"; id?: number; message: string };

let sessionPromise: Promise<TtsSession> | null = null;
let latestRequestedId = 0;
let isProcessing = false;
let pendingRequest: { id: number; text: string } | null = null;

function shiftWavSampleRate(wavBuffer: ArrayBuffer, pitchFactor: number): ArrayBuffer {
  if (wavBuffer.byteLength < 44) return wavBuffer;

  const view = new DataView(wavBuffer);
  const numChannels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bitsPerSample = view.getUint16(34, true);

  if (!numChannels || !sampleRate || !bitsPerSample) {
    return wavBuffer;
  }

  const shiftedRate = Math.max(8000, Math.round(sampleRate * pitchFactor));
  const bytesPerSample = bitsPerSample / 8;
  view.setUint32(24, shiftedRate, true);
  view.setUint32(28, shiftedRate * numChannels * bytesPerSample, true);
  return wavBuffer;
}

function getSession(): Promise<TtsSession> {
  if (!sessionPromise) {
    sessionPromise = TtsSession.create({
      voiceId: MALE_PIPER_VOICE,
      wasmPaths: {
        onnxWasm: ONNX_WASM_BASE,
        piperData: `${WASM_BASE}.data`,
        piperWasm: `${WASM_BASE}.wasm`,
      },
    }).catch((error) => {
      TtsSession._instance = null;
      sessionPromise = null;
      throw error;
    });
  }

  return sessionPromise;
}

function post(message: WorkerOutboundMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    self.postMessage(message, { transfer });
  } else {
    self.postMessage(message);
  }
}

async function processQueue(): Promise<void> {
  if (isProcessing) return;
  isProcessing = true;

  try {
    while (pendingRequest) {
      const request = pendingRequest;
      pendingRequest = null;

      if (request.id < latestRequestedId) {
        continue;
      }

      try {
        const session = await getSession();
        if (request.id < latestRequestedId) {
          continue;
        }

        const wavBlob = await session.predict(request.text);
        if (request.id < latestRequestedId) {
          continue;
        }

        const rawBuffer = await wavBlob.arrayBuffer();
        const deeperBuffer = shiftWavSampleRate(rawBuffer, VOICE_PITCH_FACTOR);
        post({ type: "audio", id: request.id, wavBuffer: deeperBuffer }, [deeperBuffer]);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        post({ type: "error", id: request.id, message });
      }
    }
  } finally {
    isProcessing = false;
  }
}

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const data = event.data;

  if (data.type === "init") {
    getSession()
      .then(() => post({ type: "ready" }))
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        post({ type: "error", message });
      });
    return;
  }

  if (data.type === "synthesize") {
    latestRequestedId = data.id;
    pendingRequest = { id: data.id, text: data.text };
    void processQueue();
  }
};
