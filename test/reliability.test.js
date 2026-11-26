import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { compressMedia } from "../src/compressor.js";
import { MediaCompressorError } from "../src/errors.js";

test("rejects malformed options with a stable error", async () => {
  for (const options of [null, [], { overwrite: "yes" }, { videoPreset: "not-a-preset" }, { audioBitrate: "fast" }]) {
    await assert.rejects(() => compressMedia(Buffer.from("x"), options), error =>
      error instanceof MediaCompressorError && error.code === "INVALID_OPTIONS");
  }
});

test("reports missing input paths with a stable code", async () => {
  await assert.rejects(() => compressMedia(path.join(os.tmpdir(), `missing-${Date.now()}.jpg`)), error =>
    error instanceof MediaCompressorError && error.code === "INPUT_NOT_FOUND");
});

test("honors an already-aborted signal before reading or processing", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => compressMedia(Buffer.from("x"), { signal: controller.signal }), error =>
    error instanceof MediaCompressorError && error.code === "ABORTED");
});
