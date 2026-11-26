import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { writeOutput, makeTempFile, removeTempDir } from "../src/utils.js";

 test("writeOutput creates parent directories and refuses accidental overwrite", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mc-test-"));
  const target = path.join(dir, "nested", "result.bin");
  try {
    assert.equal(await writeOutput(target, Buffer.from("first")), target);
    await assert.rejects(() => writeOutput(target, Buffer.from("second")), { code: "EEXIST" });
    assert.equal(await fs.readFile(target, "utf8"), "first");
    await writeOutput(target, Buffer.from("second"), { overwrite: true });
    assert.equal(await fs.readFile(target, "utf8"), "second");
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("temporary directories can be safely cleaned more than once", async () => {
  const temp = await makeTempFile(".tmp");
  await fs.writeFile(temp.filepath, "temporary");
  await removeTempDir(temp.dir);
  await removeTempDir(temp.dir);
  await assert.rejects(() => fs.stat(temp.dir), { code: "ENOENT" });
});

