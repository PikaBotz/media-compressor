import test from "node:test";
import assert from "node:assert/strict";
import { compressMedia, getFfmpegPath, MediaCompressorError, ERROR_CODES } from "../src/index.js";

test("exports the public API", () => {
  assert.equal(typeof compressMedia, "function");
  assert.equal(typeof getFfmpegPath, "function");
  assert.equal(typeof MediaCompressorError, "function");
  assert.equal(ERROR_CODES.INPUT_TOO_LARGE, "INPUT_TOO_LARGE");
  assert.equal(ERROR_CODES.OUTPUT_EXISTS, "EEXIST");
  assert.ok(Object.isFrozen(ERROR_CODES));
});

test("getFfmpegPath rejects an invalid explicit executable without fallback", async () => {
  await assert.rejects(
    () => getFfmpegPath("/definitely/missing/custom ffmpeg"),
    error => error.code === ERROR_CODES.FFMPEG_NOT_FOUND
  );
});

test("getFfmpegPath resolves a string fallback", async () => {
  const resolved = await getFfmpegPath();
  assert.equal(typeof resolved, "string");
  assert.ok(resolved.length > 0);
});


test("MediaCompressorError preserves stable code and cause", () => {
  const cause = new Error("underlying failure");
  const error = new MediaCompressorError("Readable message", ERROR_CODES.ENCODING_FAILED, { cause });
  assert.equal(error.name, "MediaCompressorError");
  assert.equal(error.code, "ENCODING_FAILED");
  assert.equal(error.cause, cause);
});

test("compressMedia rejects invalid option shapes consistently", async () => {
  await assert.rejects(() => compressMedia(Buffer.from("x"), null), error => error.code === ERROR_CODES.INVALID_OPTIONS);
  await assert.rejects(() => compressMedia(Buffer.from("x"), { stream: "yes" }), error => error.code === ERROR_CODES.INVALID_OPTIONS);
  await assert.rejects(() => compressMedia(Buffer.from("x"), { output: "file" }), error => error.code === ERROR_CODES.INVALID_OPTIONS);
});
