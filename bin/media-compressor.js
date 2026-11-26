#!/usr/bin/env node
import { readFile, mkdir, rm, stat, mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { commitStagedFile, writeBufferSafely } from './output.js';
import { compressMedia } from '../dist/index.js';

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const HELP = `@pikabotz/media-compressor ${packageJson.version}

Usage:
  media-compressor <input...> [options]

Options:
  -o, --output <file>       Output file (only with one input)
      --out-dir <directory> Output directory for multiple inputs
      --mode <quality|size> Compression mode (default: quality)
  -q, --quality <1-100>     Image quality (default: 88 quality / 55 size)
      --max-dimension <px>  Maximum image/video dimension (default: 1920)
      --crf <0-51>          Video CRF (default: 25 quality / 30 size)
      --preset <name>       FFmpeg video preset
      --audio-bitrate <rate> Audio bitrate (e.g. 128k)
      --type <type>         Force category: image, sticker, gif, video
      --ffmpeg-path <path>  Explicit FFmpeg executable path
      --timeout <ms>        Processing timeout (default: 600000)
      --max-input-bytes <n|infinity> Maximum input size (default: 536870912)
      --stream <mode>        Processing: auto, true, or false (default: auto)
      --stream-threshold <n> Auto-stream threshold in bytes (default: 52428800)
      --json                Print machine-readable JSON results
      --overwrite           Replace an existing output file
      --quiet               Suppress progress and summary output
  -h, --help                Show this help
  -v, --version             Show version

Examples:
  media-compressor photo.jpg
  media-compressor input.mp4 -o compressed.mp4 --mode size
  media-compressor a.jpg b.png --out-dir ./compressed --quality 75
`;

function parseArgs(argv) {
  const options = { inputs: [], mode: 'quality', json: false, quiet: false, overwrite: false };
  const valueFlags = new Map([
    ['-o', 'output'], ['--output', 'output'], ['--out-dir', 'outDir'],
    ['--mode', 'mode'], ['-q', 'imageQuality'], ['--quality', 'imageQuality'],
    ['--max-dimension', 'maxDimension'], ['--crf', 'videoCrf'], ['--preset', 'videoPreset'],
    ['--audio-bitrate', 'audioBitrate'], ['--type', 'type'],
    ['--ffmpeg-path', 'ffmpegPath'], ['--timeout', 'timeout'], ['--max-input-bytes', 'maxInputBytes'],
    ['--stream', 'stream'], ['--stream-threshold', 'streamThreshold']
  ]);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--version' || arg === '-v') options.version = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--quiet') options.quiet = true;
    else if (arg === '--overwrite') options.overwrite = true;
    else if (valueFlags.has(arg)) {
      const key = valueFlags.get(arg);
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
      options[key] = value;
    } else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else options.inputs.push(arg);
  }
  if (options.stream !== undefined && !['auto', 'true', 'false'].includes(options.stream)) throw new Error('--stream must be auto, true, or false.');
  if (options.stream === 'true') options.stream = true;
  if (options.stream === 'false') options.stream = false;
  for (const key of ['imageQuality', 'maxDimension', 'videoCrf', 'timeout', 'maxInputBytes', 'streamThreshold']) {
    if (options[key] !== undefined) {
      const raw = options[key];
      if (key === 'maxInputBytes' && typeof raw === 'string' && raw.toLowerCase() === 'infinity') {
        options[key] = Infinity;
        continue;
      }
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error(`${key} must be a number`);
      options[key] = value;
    }
  }
  if (options.help || options.version) return options;
  if (!options.inputs.length) throw new Error('Provide at least one input file. Use --help for usage.');
  if (options.output && options.inputs.length !== 1) throw new Error('--output can only be used with one input. Use --out-dir for batches.');
  if (options.output && options.outDir) throw new Error('Use either --output or --out-dir, not both.');
  if (!['quality', 'size'].includes(options.mode)) throw new Error('--mode must be quality or size.');
  if (options.imageQuality !== undefined && (!Number.isInteger(options.imageQuality) || options.imageQuality < 1 || options.imageQuality > 100)) throw new Error('--quality must be an integer from 1 to 100.');
  if (options.videoCrf !== undefined && (!Number.isInteger(options.videoCrf) || options.videoCrf < 0 || options.videoCrf > 51)) throw new Error('--crf must be an integer from 0 to 51.');
  if (options.maxDimension !== undefined && (!Number.isInteger(options.maxDimension) || options.maxDimension < 1)) throw new Error('--max-dimension must be a positive integer.');
  if (options.timeout !== undefined && options.timeout <= 0) throw new Error('--timeout must be positive.');
  if (options.maxInputBytes !== undefined && options.maxInputBytes !== Infinity && (!Number.isSafeInteger(options.maxInputBytes) || options.maxInputBytes < 1)) throw new Error('--max-input-bytes must be a positive safe integer.');
  if (options.streamThreshold !== undefined && (!Number.isSafeInteger(options.streamThreshold) || options.streamThreshold < 1)) throw new Error('--stream-threshold must be a positive safe integer.');
  return options;
}

function defaultOutputPath(input, outDir, format) {
  const parsed = path.parse(input);
  const directory = outDir ? path.resolve(outDir) : parsed.dir || process.cwd();
  return path.join(directory, `${parsed.name}.compressed.${format}`);
}

async function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); }
  catch (error) { process.stderr.write(`Error: ${error.message}\nUse --help for usage.\n`); process.exitCode = 2; return; }
  if (args.help) { process.stdout.write(HELP); return; }
  if (args.version) { process.stdout.write(`${packageJson.version}\n`); return; }

  const { inputs, output, outDir, json, quiet, overwrite, ...compressionOptions } = args;
  const results = [];
  const committedTargets = new Set();
  for (const input of inputs) {
    try {
      const absoluteInput = path.resolve(input);
      const inputStats = await stat(absoluteInput);
      if (!inputStats.isFile()) throw new Error(`Input is not a regular file: ${input}`);
      const streamRequested = compressionOptions.stream === true ||
        (compressionOptions.stream !== false && inputStats.size >= (compressionOptions.streamThreshold ?? 50 * 1024 * 1024));
      let result;
      let target;
      if (streamRequested) {
        const provisionalDir = await mkdtemp(path.join(os.tmpdir(), 'media-compressor-cli-'));
        const provisional = path.join(provisionalDir, `${randomUUID()}.mp4`);
        try {
          result = await compressMedia(absoluteInput, { ...compressionOptions, output: 'file', filepath: provisional });
          target = output ? path.resolve(output) : defaultOutputPath(input, outDir, result.format);
          const normalizedTarget = path.resolve(target);
          if (committedTargets.has(normalizedTarget)) throw new Error(`Multiple inputs resolve to the same output: ${normalizedTarget}`);
          await mkdir(path.dirname(normalizedTarget), { recursive: true });
          try { target = await commitStagedFile(provisional, normalizedTarget, overwrite); }
          catch (error) {
            if (error.code === 'EEXIST') throw new Error(`Output already exists: ${normalizedTarget}. Pass --overwrite to replace it.`);
            throw error;
          }
          committedTargets.add(normalizedTarget);
        } finally { await rm(provisionalDir, { recursive: true, force: true }); }
      } else {
        result = await compressMedia(absoluteInput, { ...compressionOptions, output: 'buffer' });
        target = output ? path.resolve(output) : defaultOutputPath(input, outDir, result.format);
        const normalizedTarget = path.resolve(target);
        if (committedTargets.has(normalizedTarget)) throw new Error(`Multiple inputs resolve to the same output: ${normalizedTarget}`);
        await mkdir(path.dirname(normalizedTarget), { recursive: true });
        try { target = await writeBufferSafely(normalizedTarget, result.buffer, overwrite); }
        catch (error) {
          if (error.code === 'EEXIST') throw new Error(`Output already exists: ${normalizedTarget}. Pass --overwrite to replace it.`);
          throw error;
        }
        committedTargets.add(normalizedTarget);
      }
      const summary = {
        input,
        output: target,
        format: result.format,
        category: result.category,
        originalSizeBytes: result.originalSizeBytes,
        sizeBytes: result.sizeBytes,
        savedBytes: result.savedBytes,
        compression: result.compression,
        message: result.message
      };
      results.push(summary);
      if (!quiet && !json) process.stdout.write(`${input} -> ${target}\n  ${result.originalSize} -> ${result.size} (${result.compression} saved)${result.message ? `\n  ${result.message}` : ''}\n`);
    } catch (error) {
      const failure = { input, error: error.message, code: error.code ?? 'ERROR' };
      results.push(failure);
      process.stderr.write(`${input}: ${failure.error}\n`);
    }
  }
  if (json) process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
  if (results.some(result => result.error)) process.exitCode = 1;
}

main().catch(error => { process.stderr.write(`Fatal: ${error.message}\n`); process.exitCode = 1; });
