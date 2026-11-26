import { writeFile, mkdir, rename, rm, copyFile, link } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/** Commit a staged file without following a destination symlink. */
export async function commitStagedFile(staged, target, overwrite = false) {
  const absolute = path.resolve(target);
  if (overwrite) {
    await rename(staged, absolute);
    return absolute;
  }
  try {
    await link(staged, absolute);
    await rm(staged, { force: true });
  } catch (error) {
    if (error.code === 'EEXIST') throw error;
    if (!['EPERM', 'EACCES', 'ENOTSUP', 'EOPNOTSUPP', 'EXDEV'].includes(error.code)) throw error;
    await copyFile(staged, absolute, constants.COPYFILE_EXCL);
    await rm(staged, { force: true });
  }
  return absolute;
}

/** Write to a unique sibling file, then atomically commit it to the destination. */
export async function writeBufferSafely(target, buffer, overwrite = false) {
  const absolute = path.resolve(target);
  await mkdir(path.dirname(absolute), { recursive: true });
  const staged = path.join(path.dirname(absolute), `.${path.basename(absolute)}.${randomUUID()}.tmp`);
  try {
    await writeFile(staged, buffer, { flag: 'wx' });
    return await commitStagedFile(staged, absolute, overwrite);
  } finally {
    await rm(staged, { force: true }).catch(() => {});
  }
}
