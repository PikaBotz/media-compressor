import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { compressMedia, getFfmpegPath } from '../src/index.js';

const ffmpegPath = await getFfmpegPath();
const ffmpegAvailable = spawnSync(ffmpegPath, ['-version'], { stdio: 'ignore' }).status === 0;

test('streams a video file through FFmpeg without buffering the input', { skip: !ffmpegAvailable && 'FFmpeg is not installed' }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-stream-video-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.mp4');
  const output = path.join(dir, 'output.mp4');
  const generated = spawnSync(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=160x120:r=15:d=1',
    '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-y', input
  ]);
  if (generated.status !== 0) return t.skip('FFmpeg does not have the libx264 encoder available');

  const fileResult = await compressMedia(input, {
    stream: true, output: 'file', filepath: output, overwrite: true,
    ffmpegPath, maxInputBytes: Infinity
  });
  assert.equal(fileResult.processing, 'stream');
  assert.equal(fileResult.output, 'file');
  assert.equal(fileResult.category, 'video');
  assert.ok((await fs.stat(output)).size > 0);

  const bufferResult = await compressMedia(input, {
    stream: 'auto', streamThreshold: 1, output: 'buffer',
    ffmpegPath, maxInputBytes: Infinity
  });
  assert.equal(bufferResult.processing, 'stream');
  assert.ok(Buffer.isBuffer(bufferResult.buffer));

  const directResult = await compressMedia(input, {
    stream: false, output: 'buffer', ffmpegPath, maxInputBytes: Infinity
  });
  assert.equal(directResult.processing, 'direct');
  assert.ok(Buffer.isBuffer(directResult.buffer));
});


let sharpAvailable = false;
try { await import('sharp'); sharpAvailable = true; } catch { /* optional runtime dependency not installed */ }

test('streams an image through Sharp when the image engine is installed', { skip: !sharpAvailable && 'Sharp is not installed' }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-stream-image-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.png');
  const output = path.join(dir, 'output.webp');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
  await fs.writeFile(input, png);
  const result = await compressMedia(input, { stream: true, output: 'file', filepath: output, overwrite: true, maxInputBytes: Infinity });
  assert.equal(result.processing, 'stream');
  assert.ok((await fs.stat(output)).size > 0);
});
