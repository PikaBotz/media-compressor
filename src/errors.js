/** Stable library error codes. Native filesystem errors may also expose Node.js codes. */
export const ERROR_CODES = Object.freeze({
  ABORTED: "ABORTED",
  ENCODING_FAILED: "ENCODING_FAILED",
  EMPTY_INPUT: "EMPTY_INPUT",
  FFMPEG_NOT_FOUND: "FFMPEG_NOT_FOUND",
  IMAGE_ENGINE_UNAVAILABLE: "IMAGE_ENGINE_UNAVAILABLE",
  INPUT_NOT_FOUND: "INPUT_NOT_FOUND",
  INPUT_READ_FAILED: "INPUT_READ_FAILED",
  INPUT_TOO_LARGE: "INPUT_TOO_LARGE",
  INVALID_OPTIONS: "INVALID_OPTIONS",
  STREAM_NOT_SUPPORTED: "STREAM_NOT_SUPPORTED",
  TIMEOUT: "TIMEOUT",
  TYPE_MISMATCH: "TYPE_MISMATCH",
  UNSUPPORTED_MEDIA: "UNSUPPORTED_MEDIA",
  OUTPUT_EXISTS: "EEXIST"
});

/** Error with a stable machine-readable code. */
export class MediaCompressorError extends Error {
  /** @param {string} message @param {string} code @param {ErrorOptions} [options] */
  constructor(message, code, options = {}) {
    super(message, options);
    this.name = "MediaCompressorError";
    this.code = code;
  }
}

export function invalidOptions(message) {
  return new MediaCompressorError(message, ERROR_CODES.INVALID_OPTIONS);
}
