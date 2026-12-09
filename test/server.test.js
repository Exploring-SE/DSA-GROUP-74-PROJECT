import assert from 'node:assert/strict';
import test from 'node:test';
import { request } from 'node:http';
import { startServer } from '../src/server.js';

function makeRequest(port, path) {
  return new Promise((resolve, reject) => {
    const requestMessage = request({ hostname: '127.0.0.1', port, path, method: 'GET' }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ response, body }));
    });
    requestMessage.on('error', reject);
    requestMessage.end();
  });
}

test('starts the existing HTTP application and serves /health', async () => {
  const logger = { log() {}, error() {} };
  const server = startServer({ port: 0, logger });

  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const result = await makeRequest(server.address().port, '/health');

    assert.equal(result.response.statusCode, 200);
    assert.deepEqual(JSON.parse(result.body), { status: 'ok' });
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
