import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { commitFile } from '../src/utils.js';

test('commitFile moves completed output without overwriting by default', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-commit-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'source.tmp');
  const target = path.join(dir, 'target.bin');
  await fs.writeFile(source, 'first');
  assert.equal(await commitFile(source, target), target);
  assert.equal(await fs.readFile(target, 'utf8'), 'first');
  const second = path.join(dir, 'second.tmp');
  await fs.writeFile(second, 'second');
  await assert.rejects(() => commitFile(second, target), error => error.code === 'EEXIST');
  assert.equal(await fs.readFile(target, 'utf8'), 'first');
});

test('commitFile supports explicit overwrite', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-commit-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'source.tmp');
  const target = path.join(dir, 'target.bin');
  await fs.writeFile(source, 'replacement');
  await fs.writeFile(target, 'original');
  await commitFile(source, target, { overwrite: true });
  assert.equal(await fs.readFile(target, 'utf8'), 'replacement');
});
