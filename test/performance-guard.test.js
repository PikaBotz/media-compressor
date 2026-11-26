import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compressMedia } from '../src/index.js';

test('rejects oversized Buffer input before media detection', async () => {
  await assert.rejects(
    () => compressMedia(Buffer.alloc(16), { maxInputBytes: 8 }),
    error => error.code === 'INPUT_TOO_LARGE'
  );
});

test('rejects oversized path and file URL inputs before reading them', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-size-guard-'));
  const file = path.join(dir, 'large.bin');
  try {
    await fs.writeFile(file, Buffer.alloc(32));
    await assert.rejects(() => compressMedia(file, { maxInputBytes: 8 }), error => error.code === 'INPUT_TOO_LARGE');
    await assert.rejects(() => compressMedia(pathToFileURL(file), { maxInputBytes: 8 }), error => error.code === 'INPUT_TOO_LARGE');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('validates maxInputBytes', async () => {
  await assert.rejects(() => compressMedia(Buffer.from('x'), { maxInputBytes: 0 }), error => error.code === 'INVALID_OPTIONS');
});


test('stream option accepts auto, true and false only', async () => {
  await assert.rejects(() => compressMedia(Buffer.from('x'), { stream: 'sometimes' }), error => error.code === 'INVALID_OPTIONS');
  await assert.rejects(() => compressMedia(Buffer.from('x'), { streamThreshold: 0 }), error => error.code === 'INVALID_OPTIONS');
});

test('forced streaming rejects Buffer inputs rather than silently buffering', async () => {
  await assert.rejects(
    () => compressMedia(Buffer.from('not-media'), { stream: true, output: 'file', filepath: './unused-output' }),
    error => error.code === 'STREAM_NOT_SUPPORTED'
  );
});
