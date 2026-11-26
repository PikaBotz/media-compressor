/// <reference types="node" />

export type CompressionMode = "quality" | "size";
export type OutputType = "buffer" | "file";
export type MediaCategory = "image" | "sticker" | "gif" | "video";
export type ProcessingMode = "stream" | "direct";
export type MediaCompressorErrorCode =
  | "ABORTED" | "ENCODING_FAILED" | "EMPTY_INPUT" | "FFMPEG_NOT_FOUND"
  | "IMAGE_ENGINE_UNAVAILABLE" | "INPUT_NOT_FOUND" | "INPUT_READ_FAILED"
  | "INPUT_TOO_LARGE" | "INVALID_OPTIONS" | "STREAM_NOT_SUPPORTED"
  | "TIMEOUT" | "TYPE_MISMATCH" | "UNSUPPORTED_MEDIA" | "EEXIST";

/** Stable machine-readable error codes. */
export const ERROR_CODES: Readonly<{
  ABORTED: "ABORTED";
  ENCODING_FAILED: "ENCODING_FAILED";
  EMPTY_INPUT: "EMPTY_INPUT";
  FFMPEG_NOT_FOUND: "FFMPEG_NOT_FOUND";
  IMAGE_ENGINE_UNAVAILABLE: "IMAGE_ENGINE_UNAVAILABLE";
  INPUT_NOT_FOUND: "INPUT_NOT_FOUND";
  INPUT_READ_FAILED: "INPUT_READ_FAILED";
  INPUT_TOO_LARGE: "INPUT_TOO_LARGE";
  INVALID_OPTIONS: "INVALID_OPTIONS";
  STREAM_NOT_SUPPORTED: "STREAM_NOT_SUPPORTED";
  TIMEOUT: "TIMEOUT";
  TYPE_MISMATCH: "TYPE_MISMATCH";
  UNSUPPORTED_MEDIA: "UNSUPPORTED_MEDIA";
  OUTPUT_EXISTS: "EEXIST";
}>;

export type MediaInput = Buffer | string | URL;

export interface CompressionOptions {
  mode?: CompressionMode;
  output?: OutputType;
  filepath?: string;
  overwrite?: boolean;
  type?: string;
  maxDimension?: number;
  imageQuality?: number;
  videoCrf?: number;
  videoPreset?: string;
  audioBitrate?: string;
  ffmpegPath?: string;
  timeout?: number;
  /** Maximum accepted input size in bytes. Defaults to 512 MiB; Infinity disables the limit. */
  maxInputBytes?: number;
  /** Processing selection: auto (default), true to require streaming for file inputs, or false to force buffered processing. */
  stream?: boolean | "auto";
  /** Minimum input file size in bytes for automatic streaming. Defaults to 50 MiB. */
  streamThreshold?: number;
  signal?: AbortSignal;
  onProgress?: (progress: { timeSeconds: number }) => void;
}

export interface QualityDetails {
  codec: string;
  value?: number;
  unit?: string;
  crf?: number;
  preset?: string;
  audioBitrate?: string;
  description: string;
}

export interface OriginalMediaDetails {
  type: string;
  format: string;
  category: MediaCategory;
  width?: number;
  height?: number;
  animated?: boolean;
}

export interface CompressionResult {
  message?: string;
  output: OutputType;
  /** Actual execution path used for this result. */
  processing?: ProcessingMode;
  buffer?: Buffer;
  filepath?: string;
  size: string;
  sizeBytes: number;
  originalSize: string;
  originalSizeBytes: number;
  saved: string;
  savedBytes: number;
  compression: string;
  mode: CompressionMode;
  quality: QualityDetails;
  type: string;
  format: string;
  category: MediaCategory;
  width?: number;
  height?: number;
  animated?: boolean;
  original: OriginalMediaDetails;
}

export class MediaCompressorError extends Error {
  code: MediaCompressorErrorCode;
  constructor(message: string, code: string, options?: ErrorOptions);
}

export function compressMedia(
  input: MediaInput,
  options?: CompressionOptions
): Promise<CompressionResult>;

/** Resolve FFmpeg using explicit path, system PATH, then optional bundled fallback. */
export function getFfmpegPath(explicitPath?: string): Promise<string>;
