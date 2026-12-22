import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export interface AtomicWriteOptions {
  mode?: number;
}

/**
 * Atomically persists JSON to disk via temp file + rename (with Windows EPERM/EBUSY retries).
 * Cleans up temp files on failure so partial writes never corrupt the target file.
 */
export async function atomicWriteJson(
  filePath: string,
  data: unknown,
  options: AtomicWriteOptions = {}
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await fs.rename(tmpPath, filePath);
      if (options.mode !== undefined) {
        await fs.chmod(filePath, options.mode).catch(() => undefined);
      }
      return;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if ((code === "EPERM" || code === "EBUSY") && attempt < 4) {
        await new Promise((r) => setTimeout(r, 15 * (attempt + 1)));
        continue;
      }
      await fs.unlink(tmpPath).catch(() => undefined);
      throw err;
    }
  }
}
