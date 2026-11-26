#!/usr/bin/env node
import { stat, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { compressMedia } from '../dist/index.js';

const input = process.argv[2];
if (!input) {
  process.stderr.write('Usage: npm run benchmark -- <media-file> [--mode quality|size] [--stream auto|true|false]\n');
  process.exitCode = 2;
} else {
  const modeIndex = process.argv.indexOf('--mode');
  const mode = modeIndex >= 0 ? process.argv[modeIndex + 1] : 'quality';
  const streamIndex = process.argv.indexOf('--stream');
  const streamArg = streamIndex >= 0 ? process.argv[streamIndex + 1] : 'auto';
  const stream = streamArg === 'true' ? true : streamArg === 'false' ? false : streamArg;
  const before = process.memoryUsage();
  const inputStats = await stat(input);
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'mc-benchmark-'));
  const started = performance.now();
  let result;
  try {
    result = await compressMedia(input, { mode, stream, output: 'file', filepath: path.join(tempDir, 'result.mp4'), maxInputBytes: Infinity });
  } catch (error) {
    await rm(tempDir, { recursive: true, force: true });
    throw error;
  }
  const elapsedMs = performance.now() - started;
  const after = process.memoryUsage();
  const report = {
    input,
    mode,
    inputBytes: inputStats.size,
    outputBytes: result.sizeBytes,
    processing: result.processing ?? 'direct',
    compression: result.compression,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    memory: {
      rssBefore: before.rss,
      rssAfter: after.rss,
      rssDelta: after.rss - before.rss,
      heapUsedDelta: after.heapUsed - before.heapUsed,
      externalDelta: after.external - before.external
    }
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  await rm(tempDir, { recursive: true, force: true });
}
