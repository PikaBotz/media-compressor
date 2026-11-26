import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { compressMedia } from "../src/index.js";
import { MediaCompressorError } from "../src/errors.js";

// A valid 1x1 PNG fixture, embedded to keep tests deterministic and repository-small.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
  "base64"
);

async function tempDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "pikabotz-media-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test("compresses a valid image buffer and returns consistent result metadata", async () => {
  const result = await compressMedia(PNG);
  assert.equal(result.output, "buffer");
  assert.ok(Buffer.isBuffer(result.buffer));
  assert.ok(result.buffer.length > 0);
  assert.equal(result.originalSizeBytes, PNG.length);
  assert.equal(result.sizeBytes, result.buffer.length);
  assert.equal(result.category, "image");
  assert.ok(result.format);
});

test("accepts filesystem paths and file URLs", async t => {
  const dir = await tempDir(t);
  const input = path.join(dir, "fixture.png");
  await fs.writeFile(input, PNG);
  const fromPath = await compressMedia(input);
  const fromUrl = await compressMedia(pathToFileURL(input));
  assert.ok(Buffer.isBuffer(fromPath.buffer));
  assert.ok(Buffer.isBuffer(fromUrl.buffer));
});

test("writes file output and refuses to overwrite unless opted in", async t => {
  const dir = await tempDir(t);
  const filepath = path.join(dir, "out.webp");
  const first = await compressMedia(PNG, { output: "file", filepath });
  assert.equal(first.filepath, filepath);
  const original = await fs.readFile(filepath);
  await assert.rejects(
    () => compressMedia(PNG, { output: "file", filepath }),
    error => error.code === "EEXIST"
  );
  assert.deepEqual(await fs.readFile(filepath), original);
  const replaced = await compressMedia(PNG, { output: "file", filepath, overwrite: true });
  assert.equal(replaced.filepath, filepath);
});

test("rejects unsupported binary data with a stable error", async () => {
  await assert.rejects(
    () => compressMedia(Buffer.from("not an image or video")),
    error => error instanceof MediaCompressorError && error.code === "UNSUPPORTED_MEDIA"
  );
});

test("rejects media type overrides that contradict detected content", async () => {
  await assert.rejects(
    () => compressMedia(PNG, { type: "video" }),
    error => error instanceof MediaCompressorError && error.code === "TYPE_MISMATCH"
  );
});

test("maps a recognized but corrupt image to ENCODING_FAILED", async () => {
  const corruptPng = Buffer.concat([PNG.subarray(0, 32), Buffer.from("broken image payload")]);
  await assert.rejects(
    () => compressMedia(corruptPng),
    error => error instanceof MediaCompressorError && error.code === "ENCODING_FAILED"
  );
});
