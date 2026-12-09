import assert from 'node:assert/strict';
import test from 'node:test';
import { getPort } from '../src/config.js';

test('defaults to port 3000 when PORT is not supplied', () => {
  assert.equal(getPort({}), 3000);
});

test('uses a valid PORT value', () => {
  assert.equal(getPort({ PORT: '4321' }), 4321);
});

test('rejects invalid PORT values', () => {
  for (const PORT of ['', 'not-a-port', '3000.5', '0', '65536', '-1']) {
    assert.throws(
      () => getPort({ PORT }),
      /PORT must be a whole number between 1 and 65535\./,
    );
  }
});
