import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MediaCompressorError, invalidOptions } from "./errors.js";
import { detectMedia, normalizeType } from "./detect.js";
import { formatBytes, makeTempFile, removeTempDir, percentageSaved, writeOutput, commitFile } from "./utils.js";
import { runFfmpeg } from "./ffmpeg.js";

const DEFAULTS = {
  mode: "quality",
  output: "buffer",
  maxDimension: 1920,
  imageQuality: undefined,
  videoCrf: undefined,
  videoPreset: undefined,
  audioBitrate: undefined,
  ffmpegPath: undefined,
  timeout: 600000,
  maxInputBytes: 512 * 1024 * 1024,
  stream: "auto",
  streamThreshold: 50 * 1024 * 1024,
  overwrite: false
};

function validateOptions(options) {
  if (options == null || typeof options !== "object" || Array.isArray(options)) throw invalidOptions("options must be an object.");
  const opts = { ...DEFAULTS, ...options };
  if (!["quality", "size"].includes(opts.mode)) throw invalidOptions('mode must be "quality" or "size".');
  if (!["buffer", "file"].includes(opts.output)) throw invalidOptions('output must be "buffer" or "file".');
  if (opts.filepath != null && (typeof opts.filepath !== "string" || !opts.filepath.trim())) throw invalidOptions("filepath must be a non-empty string.");
  if (typeof opts.overwrite !== "boolean") throw invalidOptions("overwrite must be a boolean.");
  if (![true, false, "auto"].includes(opts.stream)) throw invalidOptions('stream must be true, false, or "auto".');
  if (!Number.isSafeInteger(opts.streamThreshold) || opts.streamThreshold < 1) throw invalidOptions("streamThreshold must be a positive safe integer.");
  if (opts.ffmpegPath != null && (typeof opts.ffmpegPath !== "string" || !opts.ffmpegPath.trim())) throw invalidOptions("ffmpegPath must be a non-empty string.");
  if (opts.videoPreset != null && (typeof opts.videoPreset !== "string" || !/^(ultrafast|superfast|veryfast|faster|fast|medium|slow|slower|veryslow|placebo)$/.test(opts.videoPreset))) throw invalidOptions("videoPreset must be a valid x264 preset.");
  if (opts.audioBitrate != null && (typeof opts.audioBitrate !== "string" || !/^\d{2,3}k$/.test(opts.audioBitrate))) throw invalidOptions("audioBitrate must look like 96k or 128k.");
  if (opts.output === "file" && !opts.filepath) throw invalidOptions('filepath is required when output is "file".');
  if (!Number.isInteger(opts.maxDimension) || opts.maxDimension < 1) throw invalidOptions("maxDimension must be a positive integer.");
  if (opts.imageQuality != null && (!Number.isInteger(opts.imageQuality) || opts.imageQuality < 1 || opts.imageQuality > 100)) throw invalidOptions("imageQuality must be an integer from 1 to 100.");
  if (opts.videoCrf != null && (!Number.isInteger(opts.videoCrf) || opts.videoCrf < 0 || opts.videoCrf > 51)) throw invalidOptions("videoCrf must be an integer from 0 to 51.");
  if (!Number.isFinite(opts.timeout) || opts.timeout <= 0) throw invalidOptions("timeout must be a positive number.");
  if (!(opts.maxInputBytes === Infinity || (Number.isSafeInteger(opts.maxInputBytes) && opts.maxInputBytes > 0))) throw invalidOptions("maxInputBytes must be a positive safe integer or Infinity.");
  if (opts.signal != null && (typeof opts.signal.aborted !== "boolean" || typeof opts.signal.addEventListener !== "function" || typeof opts.signal.removeEventListener !== "function")) throw invalidOptions("signal must be an AbortSignal.");
  if (opts.onProgress != null && typeof opts.onProgress !== "function") throw invalidOptions("onProgress must be a function.");
  return opts;
}

function makeResult({ output, buffer, filepath, originalSize, outputSize, mode, quality, type, format, category, original, width, height, animated, message, processing }) {
  const savedBytes = Math.max(0, originalSize - outputSize);
  const result = {
    ...(message ? { message } : {}),
    output,
    ...(processing ? { processing } : {}),
    ...(output === "buffer" ? { buffer } : { filepath }),
    size: formatBytes(outputSize),
    sizeBytes: outputSize,
    originalSize: formatBytes(originalSize),
    originalSizeBytes: originalSize,
    saved: formatBytes(savedBytes),
    savedBytes,
    compression: `${percentageSaved(originalSize, outputSize).toFixed(2)}%`,
    mode,
    quality,
    type,
    format,
    category,
    ...(width != null ? { width } : {}),
    ...(height != null ? { height } : {}),
    ...(animated != null ? { animated } : {}),
    original
  };
  return result;
}

async function outputResult(buffer, opts, extension) {
  if (opts.output === "buffer") return { buffer };
  const target = opts.filepath || (await makeTempFile(extension)).filepath;
  return { filepath: await writeOutput(target, buffer, { overwrite: opts.overwrite }) };
}

async function loadSharp() {
  try {
    const mod = await import("sharp");
    return mod.default ?? mod;
  } catch (error) {
    throw new MediaCompressorError(
      "Image processing engine could not be loaded. On Android/Termux try: npm install --cpu=wasm32 sharp @img/sharp-wasm32. See Sharp's installation guide for WASM limitations.",
      "IMAGE_ENGINE_UNAVAILABLE", { cause: error }
    );
  }
}

async function compressImage(inputBuffer, detected, category, opts) {
  let image;
  try {
    const sharp = await loadSharp();
    image = sharp(inputBuffer, { animated: category === "gif" || category === "sticker" });
    const metadata = await image.metadata();
    const quality = opts.imageQuality ?? (opts.mode === "quality" ? 88 : 55);
    if (opts.mode === "size" && metadata.width && metadata.height &&
        (metadata.width > opts.maxDimension || metadata.height > opts.maxDimension)) {
      image = image.resize({
        width: opts.maxDimension,
        height: opts.maxDimension,
        fit: "inside",
        withoutEnlargement: true
      });
    }
    const compressed = await image.webp({ quality, effort: 6 }).toBuffer();
    const resultBuffer = compressed.length < inputBuffer.length ? compressed : inputBuffer;
    const fallback = resultBuffer === inputBuffer;
    const output = await outputResult(resultBuffer, opts, fallback ? `.${detected.ext}` : ".webp");
    const outputMetadata = fallback ? metadata : await sharp(resultBuffer, { animated: true }).metadata();
    return makeResult({
      ...output,
      output: opts.output,
      processing: "direct",
      originalSize: inputBuffer.length,
      outputSize: resultBuffer.length,
      mode: fallback ? "size" : opts.mode,
      quality: fallback
        ? { codec: "Original", description: "Original retained because compression did not reduce file size." }
        : { codec: "WebP", value: quality, unit: "quality", description: opts.mode === "quality" ? "High visual quality" : "Aggressive compression" },
      type: fallback ? detected.mime : "image/webp",
      format: fallback ? detected.ext : "webp",
      category,
      width: outputMetadata.width,
      height: outputMetadata.height,
      animated: Boolean(outputMetadata.pages && outputMetadata.pages > 1),
      message: fallback ? "Original media retained because the compressed output was not smaller." : undefined,
      original: {
        type: detected.mime, format: detected.ext, category: detected.category,
        width: metadata.width, height: metadata.height,
        animated: Boolean(metadata.pages && metadata.pages > 1)
      }
    });
  } catch (error) {
    if (error instanceof MediaCompressorError || error.code === "EEXIST") throw error;
    throw new MediaCompressorError(`Image processing failed: ${error.message}`, "ENCODING_FAILED", { cause: error });
  }
}

async function compressVideo(inputBuffer, detected, opts) {
  let inputTemp, outputTemp;
  try {
    inputTemp = await makeTempFile(`.${detected.ext || "bin"}`);
    outputTemp = await makeTempFile(".mp4");
    await fs.writeFile(inputTemp.filepath, inputBuffer);

    const crf = opts.videoCrf ?? (opts.mode === "quality" ? 25 : 30);
    const preset = opts.videoPreset ?? (opts.mode === "quality" ? "medium" : "slow");
    const audioBitrate = opts.audioBitrate ?? (opts.mode === "quality" ? "128k" : "96k");
    const args = [
      "-y", "-i", inputTemp.filepath,
      "-c:v", "libx264", "-crf", String(crf), "-preset", preset,
      "-c:a", "aac", "-b:a", audioBitrate,
      "-pix_fmt", "yuv420p", "-movflags", "+faststart"
    ];
    if (opts.mode === "size") {
      args.push("-vf", `scale='min(${opts.maxDimension},iw)':-2`);
    }
    args.push(outputTemp.filepath);
    await runFfmpeg(args, opts);

    const compressed = await fs.readFile(outputTemp.filepath);
    const fallback = compressed.length >= inputBuffer.length;
    const resultBuffer = fallback ? inputBuffer : compressed;
    const output = await outputResult(resultBuffer, opts, fallback ? `.${detected.ext}` : ".mp4");

    return makeResult({
      ...output,
      output: opts.output,
      processing: "direct",
      originalSize: inputBuffer.length,
      outputSize: resultBuffer.length,
      mode: fallback ? "size" : opts.mode,
      quality: fallback
        ? { codec: "Original", description: "Original retained because compression did not reduce file size." }
        : { codec: "H.264", crf, preset, audioBitrate, description: opts.mode === "quality" ? "High visual quality" : "Aggressive compression" },
      type: fallback ? detected.mime : "video/mp4",
      format: fallback ? detected.ext : "mp4",
      category: "video",
      message: fallback ? "Original media retained because the compressed output was not smaller." : undefined,
      original: { type: detected.mime, format: detected.ext, category: detected.category }
    });
  } catch (error) {
    if (error instanceof MediaCompressorError || error.code === "EEXIST") throw error;
    throw new MediaCompressorError(`Video processing failed: ${error.message}`, "ENCODING_FAILED", { cause: error });
  } finally {
    await removeTempDir(inputTemp?.dir);
    await removeTempDir(outputTemp?.dir);
  }
}

async function compressFileStream(inputPath, detected, category, opts, originalSize) {
  let outputTemp;
  try {
    const isVideo = category === "video";
    outputTemp = await makeTempFile(isVideo ? ".mp4" : ".webp");
    if (isVideo) {
      const crf = opts.videoCrf ?? (opts.mode === "quality" ? 25 : 30);
      const preset = opts.videoPreset ?? (opts.mode === "quality" ? "medium" : "slow");
      const audioBitrate = opts.audioBitrate ?? (opts.mode === "quality" ? "128k" : "96k");
      const args = ["-y", "-i", inputPath, "-c:v", "libx264", "-crf", String(crf), "-preset", preset,
        "-c:a", "aac", "-b:a", audioBitrate, "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
      if (opts.mode === "size") args.push("-vf", `scale='min(${opts.maxDimension},iw)':-2`);
      args.push(outputTemp.filepath);
      await runFfmpeg(args, opts);
    } else {
      const sharp = await loadSharp();
      const source = sharp({ animated: category === "gif" || category === "sticker" });
      const metadata = await sharp(inputPath, { animated: category === "gif" || category === "sticker" }).metadata();
      const quality = opts.imageQuality ?? (opts.mode === "quality" ? 88 : 55);
      let transformer = source;
      if (opts.mode === "size" && metadata.width && metadata.height &&
          (metadata.width > opts.maxDimension || metadata.height > opts.maxDimension)) {
        transformer = transformer.resize({ width: opts.maxDimension, height: opts.maxDimension, fit: "inside", withoutEnlargement: true });
      }
      transformer = transformer.webp({ quality, effort: 6 });
      const timeoutController = new AbortController();
      let timedOut = false;
      const timeoutTimer = setTimeout(() => { timedOut = true; timeoutController.abort(); }, opts.timeout);
      timeoutTimer.unref?.();
      const streamSignal = opts.signal ? AbortSignal.any([opts.signal, timeoutController.signal]) : timeoutController.signal;
      try {
        await pipeline(createReadStream(inputPath), transformer,
          (await import("node:fs")).createWriteStream(outputTemp.filepath, { flags: "wx" }),
          { signal: streamSignal });
      } catch (error) {
        if (opts.signal?.aborted) throw new MediaCompressorError("Compression was aborted.", "ABORTED", { cause: error });
        if (timedOut) throw new MediaCompressorError("Image streaming timed out.", "TIMEOUT", { cause: error });
        throw error;
      } finally { clearTimeout(timeoutTimer); }
    }

    const compressedStat = await fs.stat(outputTemp.filepath);
    const fallback = compressedStat.size >= originalSize;
    let outputSize = compressedStat.size;
    if (fallback) {
      outputSize = originalSize;
      if (opts.output === "buffer") {
        const buffer = await fs.readFile(inputPath);
        const metadata = isVideo ? {} : await (await loadSharp())(inputPath, { animated: true }).metadata();
        return makeResult({ output: "buffer", buffer, originalSize, outputSize, mode: "size",
          quality: { codec: "Original", description: "Original retained because compression did not reduce file size." },
          type: detected.mime, format: detected.ext, category,
          width: metadata.width, height: metadata.height, animated: metadata.pages ? metadata.pages > 1 : undefined,
          processing: "stream", message: "Original media retained because compression did not reduce file size.",
          original: { type: detected.mime, format: detected.ext, category: detected.category,
            width: metadata.width, height: metadata.height, animated: metadata.pages ? metadata.pages > 1 : undefined }
        });
      }
      const originalTemp = await makeTempFile(`.${detected.ext || "bin"}`);
      try {
        await fs.copyFile(inputPath, originalTemp.filepath);
        const filepath = await commitFile(originalTemp.filepath, opts.filepath, { overwrite: opts.overwrite });
        const metadata = isVideo ? {} : await (await loadSharp())(filepath, { animated: true }).metadata();
        return makeResult({ output: "file", filepath, originalSize, outputSize, mode: "size",
          quality: { codec: "Original", description: "Original retained because compression did not reduce file size." },
          type: detected.mime, format: detected.ext, category,
          width: metadata.width, height: metadata.height, animated: metadata.pages ? metadata.pages > 1 : undefined,
          processing: "stream", message: "Original media retained because compression did not reduce file size.",
          original: { type: detected.mime, format: detected.ext, category: detected.category,
            width: metadata.width, height: metadata.height, animated: metadata.pages ? metadata.pages > 1 : undefined }
        });
      } finally { await removeTempDir(originalTemp.dir); }
    }
    let filepath;
    let resultBuffer;
    if (opts.output === "buffer") {
      resultBuffer = await fs.readFile(outputTemp.filepath);
      filepath = undefined;
    } else {
      filepath = await commitFile(outputTemp.filepath, opts.filepath, { overwrite: opts.overwrite });
    }
    const metadataPath = filepath ?? outputTemp.filepath;
    const metadata = isVideo ? {} : await (await loadSharp())(metadataPath, { animated: true }).metadata();
    const quality = isVideo
      ? { codec: "H.264", crf: opts.videoCrf ?? (opts.mode === "quality" ? 25 : 30),
          preset: opts.videoPreset ?? (opts.mode === "quality" ? "medium" : "slow"),
          audioBitrate: opts.audioBitrate ?? (opts.mode === "quality" ? "128k" : "96k"),
          description: opts.mode === "quality" ? "High visual quality" : "Aggressive compression" }
      : { codec: "WebP", value: opts.imageQuality ?? (opts.mode === "quality" ? 88 : 55), unit: "quality",
          description: opts.mode === "quality" ? "High visual quality" : "Aggressive compression" };
    return makeResult({ output: opts.output, filepath, buffer: resultBuffer, originalSize, outputSize, mode: opts.mode, quality,
      type: isVideo ? "video/mp4" : "image/webp", format: isVideo ? "mp4" : "webp", category,
      width: metadata.width, height: metadata.height, animated: metadata.pages ? metadata.pages > 1 : undefined,
      processing: "stream", original: { type: detected.mime, format: detected.ext, category: detected.category } });
  } catch (error) {
    if (error instanceof MediaCompressorError || error.code === "EEXIST") throw error;
    if (opts.signal?.aborted) throw new MediaCompressorError("Compression was aborted.", "ABORTED", { cause: error });
    throw new MediaCompressorError(`Streaming compression failed: ${error.message}`, "ENCODING_FAILED", { cause: error });
  } finally { await removeTempDir(outputTemp?.dir); }
}

/**
 * Compress an image, animated image, sticker or video.
 *
 * @param {Buffer|string} input Buffer or local filesystem path.
 * @param {object} [options] Compression options.
 * @returns {Promise<object>} Compression result and statistics.
 */
export async function compressMedia(input, options = {}) {
  const opts = validateOptions(options);
  if (opts.signal?.aborted) throw new MediaCompressorError("Compression was aborted.", "ABORTED");
  if (!Buffer.isBuffer(input) && typeof input !== "string" && !(input instanceof URL)) {
    throw new TypeError("input must be a Buffer, file path, or file URL.");
  }

  const isBufferInput = Buffer.isBuffer(input);
  if (opts.stream === true && isBufferInput) {
    throw new MediaCompressorError("Streaming requires a filesystem path or file URL input; Buffer inputs are already in memory.", "STREAM_NOT_SUPPORTED");
  }
  let inputPath = null;
  let inputSize;
  let header;
  if (!isBufferInput) {
    try {
      inputPath = input instanceof URL ? fileURLToPath(input) : path.resolve(input);
      const stats = await fs.stat(inputPath);
      if (!stats.isFile()) throw Object.assign(new Error("Input path is not a regular file."), { code: "EINVAL" });
      inputSize = stats.size;
      if (inputSize === 0) throw new MediaCompressorError("Cannot compress an empty input.", "EMPTY_INPUT");
      if (inputSize > opts.maxInputBytes) throw new MediaCompressorError(`Input is ${inputSize} bytes, exceeding maxInputBytes (${opts.maxInputBytes}).`, "INPUT_TOO_LARGE");
      const handle = await fs.open(inputPath, "r");
      try { const buffer = Buffer.alloc(Math.min(4100, inputSize)); await handle.read(buffer, 0, buffer.length, 0); header = buffer; }
      finally { await handle.close(); }
    } catch (error) {
      if (error instanceof MediaCompressorError) throw error;
      const code = error.code === "ENOENT" ? "INPUT_NOT_FOUND" : "INPUT_READ_FAILED";
      throw new MediaCompressorError(`Unable to read input: ${error.message}`, code, { cause: error });
    }
  } else {
    inputSize = input.length;
    if (!inputSize) throw new MediaCompressorError("Cannot compress an empty input.", "EMPTY_INPUT");
    if (inputSize > opts.maxInputBytes) throw new MediaCompressorError(`Input is ${inputSize} bytes, exceeding maxInputBytes (${opts.maxInputBytes}).`, "INPUT_TOO_LARGE");
  }

  const detected = await detectMedia(isBufferInput ? input : header);
  const override = normalizeType(opts.type);
  if (override && override !== detected.category && !(override === "image" && detected.category === "sticker")) {
    throw new MediaCompressorError(`The requested type "${override}" does not match detected media category "${detected.category}".`, "TYPE_MISMATCH");
  }
  const category = override ?? detected.category;

  const canStream = !isBufferInput;
  const shouldStream = opts.stream === true || (opts.stream === "auto" && canStream && inputSize >= opts.streamThreshold);
  if (shouldStream) return compressFileStream(inputPath, detected, category, opts, inputSize);

  let inputBuffer;
  try { inputBuffer = isBufferInput ? input : await fs.readFile(inputPath); }
  catch (error) { throw new MediaCompressorError(`Unable to read input: ${error.message}`, "INPUT_READ_FAILED", { cause: error }); }
  if (category === "video") return compressVideo(inputBuffer, detected, opts);
  return compressImage(inputBuffer, detected, category, opts);
}
