import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/media-compressor.js", import.meta.url));
const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
function run(args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
}

test("CLI help and version exit successfully", () => {
  const help = run(["--help"]);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /Usage:/);
  const version = run(["--version"]);
  assert.equal(version.status, 0, version.stderr);
  assert.equal(version.stdout.trim(), pkg.version);
});

test("CLI rejects missing input and unknown flags", () => {
  const missing = run([]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /Provide at least one input/);
  const unknown = run(["--not-a-real-option"]);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Unknown option/);
});

test("CLI validates conflicting output arguments", () => {
  const result = run(["one.png", "two.png", "--output", "out.webp"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /only be used with one input/);
});
