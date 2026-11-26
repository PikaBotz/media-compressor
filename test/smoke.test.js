import test from "node:test";
import assert from "node:assert/strict";
import { compressMedia, MediaCompressorError } from "../src/index.js";

test("rejects invalid input types", async () => {
  await assert.rejects(() => compressMedia(123), TypeError);
});

test("rejects empty buffers", async () => {
  await assert.rejects(
    () => compressMedia(Buffer.alloc(0)),
    error => error instanceof MediaCompressorError && error.code === "EMPTY_INPUT"
  );
});

test("validates compression options", async () => {
  await assert.rejects(
    () => compressMedia(Buffer.from("x"), { mode: "fast" }),
    error => error.code === "INVALID_OPTIONS"
  );
});
