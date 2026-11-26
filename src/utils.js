import fs from "node:fs/promises";
import { constants } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(2)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export async function makeTempFile(extension) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "media-compressor-"));
  return { dir, filepath: path.join(dir, `${crypto.randomUUID()}${extension}`) };
}

export async function removeTempDir(dir) {
  if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
}

export async function writeOutput(filepath, buffer, { overwrite = false } = {}) {
  const absolute = path.resolve(filepath);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, buffer, { flag: "wx" });
    if (overwrite) {
      await fs.rename(temporary, absolute);
    } else {
      // link() is atomic where supported; Android shared storage may reject hard links.
      try {
        await fs.link(temporary, absolute);
        await fs.rm(temporary, { force: true });
      } catch (error) {
        if (!["EPERM", "EACCES", "ENOTSUP", "EOPNOTSUPP", "EXDEV"].includes(error.code)) throw error;
        await fs.copyFile(temporary, absolute, constants.COPYFILE_EXCL);
        await fs.rm(temporary, { force: true });
      }
    }
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  return absolute;
}

export function percentageSaved(original, output) {
  if (!original) return 0;
  return Math.max(0, (1 - output / original) * 100);
}

/** Atomically move a completed temporary file into its destination. */
export async function commitFile(source, filepath, { overwrite = false } = {}) {
  const absolute = path.resolve(filepath);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  const staged = `${absolute}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.copyFile(source, staged, constants.COPYFILE_EXCL);
    if (overwrite) {
      await fs.rename(staged, absolute);
    } else {
      try {
        await fs.link(staged, absolute);
        await fs.rm(staged, { force: true });
      } catch (error) {
        if (error.code === "EEXIST") throw error;
        if (!["EPERM", "EACCES", "ENOTSUP", "EOPNOTSUPP", "EXDEV"].includes(error.code)) throw error;
        await fs.copyFile(staged, absolute, constants.COPYFILE_EXCL);
        await fs.rm(staged, { force: true });
      }
    }
    await fs.rm(source, { force: true });
    return absolute;
  } catch (error) {
    await fs.rm(staged, { force: true }).catch(() => {});
    throw error;
  }
}
