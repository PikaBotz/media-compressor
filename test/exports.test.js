
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as esm from "../dist/index.js";

const require = createRequire(import.meta.url);
const cjs = require("../dist/index.cjs");

test("ESM and CommonJS builds expose the same public API", () => {
  const expected = {
    compressMedia: "function",
    getFfmpegPath: "function",
    MediaCompressorError: "function",
    ERROR_CODES: "object"
  };

  for (const [name, expectedType] of Object.entries(expected)) {
    assert.ok(name in esm, `ESM missing export: ${name}`);
    assert.ok(name in cjs, `CommonJS missing export: ${name}`);

    assert.equal(typeof esm[name], expectedType, `Unexpected ESM type: ${name}`);
    assert.equal(typeof cjs[name], expectedType, `Unexpected CommonJS type: ${name}`);
  }

  assert.deepEqual(Object.keys(esm).sort(), Object.keys(cjs).sort());
});
