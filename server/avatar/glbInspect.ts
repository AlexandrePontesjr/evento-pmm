export interface GlbInspectionValid {
  valid: true;
  bytes: number;
  nodeCount: number;
  mixamoBoneCount: number;
  hasMixamoRig: boolean;
  hasSkeletonNodes: boolean;
  animationNames: string[];
  hasEmbeddedAnimations: boolean;
  morphTargets: string[];
}

export interface GlbInspectionInvalid {
  valid: false;
  reason: string;
}

export type GlbInspectionResult = GlbInspectionValid | GlbInspectionInvalid;

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_JSON_CHUNK_TYPE = 0x4e4f534a; // "JSON"
const CORE_HUMANOID_BONES = ["hips", "spine", "head"];

interface ParsedGltfJson {
  nodes?: Array<{ name?: string; skin?: number }>;
  skins?: Array<{ joints?: number[] }>;
  animations?: Array<{ name?: string }>;
  meshes?: Array<{ extras?: { targetNames?: string[] } }>;
}

function normalizeBoneKey(name: string): string {
  return name
    .replace(/^mixamorig\d*[:_.-]?/i, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

/**
 * Validates a GLB v2 binary buffer and inspects its embedded glTF JSON chunk
 * for Mixamo skeleton bones, embedded animations, and morph targets.
 */
export function inspectGlbBuffer(buffer: Buffer): GlbInspectionResult {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) {
    return { valid: false, reason: "Arquivo GLB vazio ou truncado (menor que 20 bytes)." };
  }

  const magic = buffer.readUInt32LE(0);
  if (magic !== GLB_MAGIC) {
    return { valid: false, reason: "Cabeçalho inválido: o arquivo não é um binário glTF (.glb)." };
  }

  const version = buffer.readUInt32LE(4);
  if (version !== 2) {
    return { valid: false, reason: `Versão GLB não suportada: ${version} (esperado 2).` };
  }

  const declaredLength = buffer.readUInt32LE(8);
  if (declaredLength > buffer.length || declaredLength < 20) {
    return { valid: false, reason: "Arquivo GLB corrompido ou incompleto." };
  }

  const jsonChunkLength = buffer.readUInt32LE(12);
  const jsonChunkType = buffer.readUInt32LE(16);
  if (jsonChunkType !== GLB_JSON_CHUNK_TYPE || 20 + jsonChunkLength > buffer.length) {
    return { valid: false, reason: "Chunk JSON do GLB inválido ou fora dos limites." };
  }

  let gltf: ParsedGltfJson;
  try {
    const rawJson = buffer.subarray(20, 20 + jsonChunkLength).toString("utf8");
    gltf = JSON.parse(rawJson) as ParsedGltfJson;
  } catch {
    return { valid: false, reason: "Metadados JSON internos do GLB estão corrompidos." };
  }

  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
  const nodeNames = nodes.map((n) => n?.name ?? "");

  const mixamoBoneCount = nodeNames.filter((name) => /^mixamorig/i.test(name)).length;
  const normalizedKeys = new Set(nodeNames.map(normalizeBoneKey));
  const hasCoreHumanoidBones = CORE_HUMANOID_BONES.every((bone) => normalizedKeys.has(bone));
  const hasSkins = Array.isArray(gltf.skins) && gltf.skins.length > 0;
  const hasMixamoRig = mixamoBoneCount >= 5 || (hasSkins && hasCoreHumanoidBones);

  const animationNames = (gltf.animations ?? [])
    .map((a) => a?.name?.trim())
    .filter((name): name is string => Boolean(name));

  const loweredAnims = new Set(animationNames.map((n) => n.toLowerCase()));
  const hasEmbeddedAnimations =
    (loweredAnims.has("bater_palmas") || loweredAnims.has("applauding loudly, clapping hands")) &&
    loweredAnims.has("falar");

  const morphTargets = Array.from(
    new Set(
      (gltf.meshes ?? []).flatMap((m) =>
        Array.isArray(m?.extras?.targetNames) ? m.extras!.targetNames! : []
      )
    )
  );

  return {
    valid: true,
    bytes: buffer.length,
    nodeCount: nodes.length,
    mixamoBoneCount,
    hasMixamoRig,
    hasSkeletonNodes: hasSkins || mixamoBoneCount > 0,
    animationNames,
    hasEmbeddedAnimations,
    morphTargets,
  };
}

/**
 * Helper used in tests to synthesize a valid minimal GLB v2 buffer from a glTF JSON object.
 */
export function buildSyntheticGlbBuffer(gltfJson: Record<string, unknown>): Buffer {
  const jsonRaw = Buffer.from(JSON.stringify(gltfJson), "utf8");
  const padLen = (4 - (jsonRaw.length % 4)) % 4;
  const paddedJson = Buffer.concat([jsonRaw, Buffer.alloc(padLen, 0x20)]);

  const totalLength = 12 + 8 + paddedJson.length;
  const out = Buffer.alloc(totalLength);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLength, 8);
  out.writeUInt32LE(paddedJson.length, 12);
  out.writeUInt32LE(GLB_JSON_CHUNK_TYPE, 16);
  paddedJson.copy(out, 20);
  return out;
}
