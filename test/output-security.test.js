import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm, symlink, writeFile, lstat } from 'node:fs/promises';
import { writeBufferSafely, commitStagedFile } from '../bin/output.js';

async function tempDir(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'media-compressor-security-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('safe overwrite replaces a symlink instead of writing through it', async t => {
  if (process.platform === 'win32') t.skip('Symlink creation may require elevated Windows permissions.');
  const dir = await tempDir(t);
  const protectedFile = path.join(dir, 'protected.txt');
  const destination = path.join(dir, 'output.txt');
  await writeFile(protectedFile, 'do not change');
  await symlink(protectedFile, destination);

  await writeBufferSafely(destination, Buffer.from('new output'), true);

  assert.equal(await readFile(protectedFile, 'utf8'), 'do not change');
  assert.equal(await readFile(destination, 'utf8'), 'new output');
  assert.equal((await lstat(destination)).isSymbolicLink(), false);
});

test('safe write refuses an existing destination without overwrite', async t => {
  const dir = await tempDir(t);
  const destination = path.join(dir, 'output.txt');
  await writeFile(destination, 'original');
  await assert.rejects(writeBufferSafely(destination, Buffer.from('replacement'), false), { code: 'EEXIST' });
  assert.equal(await readFile(destination, 'utf8'), 'original');
});

test('staged overwrite replaces a destination symlink without following it', async t => {
  if (process.platform === 'win32') t.skip('Symlink creation may require elevated Windows permissions.');
  const dir = await tempDir(t);
  const protectedFile = path.join(dir, 'protected.txt');
  const destination = path.join(dir, 'output.txt');
  const staged = path.join(dir, 'staged.tmp');
  await writeFile(protectedFile, 'protected');
  await writeFile(staged, 'staged output');
  await symlink(protectedFile, destination);

  await commitStagedFile(staged, destination, true);

  assert.equal(await readFile(protectedFile, 'utf8'), 'protected');
  assert.equal(await readFile(destination, 'utf8'), 'staged output');
  assert.equal((await lstat(destination)).isSymbolicLink(), false);
});
