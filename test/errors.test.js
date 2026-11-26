import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES, MediaCompressorError, invalidOptions } from '../src/errors.js';

test('public error codes are stable, frozen and unique', () => {
  assert.equal(Object.isFrozen(ERROR_CODES), true);
  assert.equal(ERROR_CODES.OUTPUT_EXISTS, 'EEXIST');
  assert.equal(ERROR_CODES.INPUT_TOO_LARGE, 'INPUT_TOO_LARGE');
  assert.equal(new Set(Object.values(ERROR_CODES)).size, Object.values(ERROR_CODES).length);
});

test('MediaCompressorError preserves its code and cause', () => {
  const cause = new Error('root cause');
  const error = new MediaCompressorError('failed', ERROR_CODES.ENCODING_FAILED, { cause });
  assert.equal(error.name, 'MediaCompressorError');
  assert.equal(error.code, 'ENCODING_FAILED');
  assert.equal(error.cause, cause);
});

test('invalidOptions uses the public INVALID_OPTIONS code', () => {
  assert.equal(invalidOptions('bad option').code, ERROR_CODES.INVALID_OPTIONS);
});
