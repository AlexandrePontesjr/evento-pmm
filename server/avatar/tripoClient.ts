import { inspectGlbBuffer } from "./glbInspect";

export const TRIPO_API_BASE = "https://api.tripo3d.ai/v2/openapi";

export interface TripoProgressEvent {
  stage: "generating_3d" | "rigging" | "downloading";
  progress: number;
  stageMessage: string;
  tripoModelTaskId?: string;
  tripoRigTaskId?: string;
}

export interface Generate3DResult {
  glbBuffer: Buffer;
  tripoModelTaskId: string;
  tripoRigTaskId: string;
}

export interface IAvatar3DProvider {
  isConfigured(): boolean;
  generateRiggedAvatar(
    imageBuffer: Buffer,
    mimeType: string,
    onProgress?: (event: TripoProgressEvent) => void | Promise<void>
  ): Promise<Generate3DResult>;
}

interface TripoApiEnvelope<T> {
  code: number;
  message?: string;
  data?: T;
}

interface TripoTaskData {
  task_id: string;
  status: "queued" | "running" | "success" | "failed" | "cancelled" | "unknown";
  progress?: number;
  output?: {
    model?: string;
    pbr_model?: string;
    base_model?: string;
  };
  result?: {
    model?: { url?: string };
    pbr_model?: { url?: string };
  };
}

function mimeToTripoExt(mimeType: string): { ext: string; fileName: string } {
  if (mimeType === "image/jpeg") return { ext: "jpg", fileName: "avatar-2d.jpg" };
  if (mimeType === "image/webp") return { ext: "webp", fileName: "avatar-2d.webp" };
  return { ext: "png", fileName: "avatar-2d.png" };
}

function extractModelUrl(task: TripoTaskData): string | null {
  return (
    task.output?.model ||
    task.output?.pbr_model ||
    task.output?.base_model ||
    task.result?.model?.url ||
    task.result?.pbr_model?.url ||
    null
  );
}

export class TripoPlatformProvider implements IAvatar3DProvider {
  private readonly staticApiKey?: string;
  private readonly apiKeyResolver?: () => string | undefined;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly pollIntervalMs: number;
  private readonly maxPollAttempts: number;

  constructor(options?: {
    apiKey?: string;
    apiKeyResolver?: () => string | undefined;
    baseUrl?: string;
    fetchImpl?: typeof fetch;
    pollIntervalMs?: number;
    maxPollAttempts?: number;
  }) {
    const explicitKey = options?.apiKey?.trim();
    this.staticApiKey = explicitKey || undefined;
    this.apiKeyResolver = options?.apiKeyResolver;
    this.baseUrl = (options?.baseUrl ?? TRIPO_API_BASE).replace(/\/$/, "");
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.pollIntervalMs = options?.pollIntervalMs ?? 3000;
    this.maxPollAttempts = options?.maxPollAttempts ?? 120;
  }

  private resolveApiKey(): string {
    return (
      this.staticApiKey ||
      this.apiKeyResolver?.()?.trim() ||
      process.env.TRIPO_API_KEY?.trim() ||
      ""
    );
  }

  isConfigured(): boolean {
    return this.resolveApiKey().length > 0;
  }

  private getApiKey(): string {
    const key = this.resolveApiKey();
    if (!key) {
      throw new Error(
        "TRIPO_API_KEY não configurada no servidor. Configure na aba Configurações ou no .env, ou use o upload direto de arquivo .glb."
      );
    }
    return key;
  }

  private async uploadImage(imageBuffer: Buffer, mimeType: string): Promise<string> {
    const apiKey = this.getApiKey();
    const { fileName } = mimeToTripoExt(mimeType);
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(imageBuffer)], { type: mimeType }), fileName);

    const res = await this.fetchImpl(`${this.baseUrl}/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
    });

    const payload = (await res.json().catch(() => ({}))) as TripoApiEnvelope<{
      image_token?: string;
    }>;
    if (!res.ok || payload.code !== 0 || !payload.data?.image_token) {
      throw new Error(
        payload.message || `Falha no upload para Tripo API (HTTP ${res.status}).`
      );
    }

    return payload.data.image_token;
  }

  private async createTask(body: Record<string, unknown>): Promise<string> {
    const apiKey = this.getApiKey();
    const res = await this.fetchImpl(`${this.baseUrl}/task`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const payload = (await res.json().catch(() => ({}))) as TripoApiEnvelope<{
      task_id?: string;
    }>;
    if (!res.ok || payload.code !== 0 || !payload.data?.task_id) {
      throw new Error(
        payload.message || `Falha ao criar task na Tripo API (HTTP ${res.status}).`
      );
    }

    return payload.data.task_id;
  }

  private async pollTask(
    taskId: string,
    onTick?: (progress: number) => void | Promise<void>
  ): Promise<TripoTaskData> {
    const apiKey = this.getApiKey();

    for (let attempt = 0; attempt < this.maxPollAttempts; attempt++) {
      const res = await this.fetchImpl(`${this.baseUrl}/task/${encodeURIComponent(taskId)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });

      const payload = (await res.json().catch(() => ({}))) as TripoApiEnvelope<TripoTaskData>;
      if (!res.ok || payload.code !== 0 || !payload.data) {
        throw new Error(
          payload.message || `Erro ao consultar task Tripo ${taskId} (HTTP ${res.status}).`
        );
      }

      const task = payload.data;
      if (typeof task.progress === "number") {
        await onTick?.(Math.max(0, Math.min(100, task.progress)));
      }

      if (task.status === "success") {
        return task;
      }

      if (task.status === "failed" || task.status === "cancelled") {
        throw new Error(`Task Tripo ${taskId} finalizou com status "${task.status}".`);
      }

      if (this.pollIntervalMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
      }
    }

    throw new Error(`Tempo limite excedido aguardando task Tripo ${taskId}.`);
  }

  async generateRiggedAvatar(
    imageBuffer: Buffer,
    mimeType: string,
    onProgress?: (event: TripoProgressEvent) => void | Promise<void>
  ): Promise<Generate3DResult> {
    await onProgress?.({
      stage: "generating_3d",
      progress: 12,
      stageMessage: "Enviando imagem 2D aprovada para a Tripo...",
    });

    const imageToken = await this.uploadImage(imageBuffer, mimeType);
    const { ext } = mimeToTripoExt(mimeType);

    const modelTaskId = await this.createTask({
      type: "image_to_model",
      file: {
        type: ext,
        file_token: imageToken,
      },
    });

    await onProgress?.({
      stage: "generating_3d",
      progress: 18,
      stageMessage: "Gerando malha 3D estilizada...",
      tripoModelTaskId: modelTaskId,
    });

    await this.pollTask(modelTaskId, async (pct) => {
      const mapped = Math.round(18 + pct * 0.37); // 18 -> 55
      await onProgress?.({
        stage: "generating_3d",
        progress: mapped,
        stageMessage: `Gerando malha 3D (${pct}%)...`,
        tripoModelTaskId: modelTaskId,
      });
    });

    const rigTaskId = await this.createTask({
      type: "animate_rig",
      original_model_task_id: modelTaskId,
      skeleton: "mixamo",
      out_format: "glb",
    });

    await onProgress?.({
      stage: "rigging",
      progress: 58,
      stageMessage: "Aplicando esqueleto Mixamo (Auto-Rig)...",
      tripoModelTaskId: modelTaskId,
      tripoRigTaskId: rigTaskId,
    });

    const rigResult = await this.pollTask(rigTaskId, async (pct) => {
      const mapped = Math.round(58 + pct * 0.32); // 58 -> 90
      await onProgress?.({
        stage: "rigging",
        progress: mapped,
        stageMessage: `Aplicando rig Mixamo (${pct}%)...`,
        tripoModelTaskId: modelTaskId,
        tripoRigTaskId: rigTaskId,
      });
    });

    const downloadUrl = extractModelUrl(rigResult);
    if (!downloadUrl) {
      throw new Error("Tripo Auto-Rig finalizou sem URL de download do arquivo .glb.");
    }

    await onProgress?.({
      stage: "downloading",
      progress: 93,
      stageMessage: "Baixando e validando arquivo .glb rigado...",
      tripoModelTaskId: modelTaskId,
      tripoRigTaskId: rigTaskId,
    });

    const glbRes = await this.fetchImpl(downloadUrl);
    if (!glbRes.ok) {
      throw new Error(`Falha ao baixar .glb da Tripo (HTTP ${glbRes.status}).`);
    }

    const glbBuffer = Buffer.from(await glbRes.arrayBuffer());
    const inspection = inspectGlbBuffer(glbBuffer);
    if (!inspection.valid) {
      throw new Error(`GLB retornado pela Tripo falhou na validação: ${inspection.reason}`);
    }

    return {
      glbBuffer,
      tripoModelTaskId: modelTaskId,
      tripoRigTaskId: rigTaskId,
    };
  }
}
