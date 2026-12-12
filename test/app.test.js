import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createApp } from '../src/http/app.js';

let server;
let baseUrl;

test.before(async () => {
  server = createApp();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

function makeRequest(path, options = {}, body = undefined) {
  return new Promise((resolve, reject) => {
    const requestUrl = new URL(path, baseUrl);
    const requestOptions = {
      hostname: requestUrl.hostname,
      port: requestUrl.port,
      path: `${requestUrl.pathname}${requestUrl.search}`,
      method: options.method ?? 'GET',
      headers: options.headers,
    };
    const httpRequest = request(requestOptions, (response) => {
      let responseBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { responseBody += chunk; });
      response.on('end', () => resolve({ response, body: responseBody }));
    });
    httpRequest.on('error', reject);
    if (body !== undefined) httpRequest.end(body);
    else httpRequest.end();
  });
}

test('GET /health responds through the real HTTP server', async () => {
  const result = await makeRequest('/health');

  assert.equal(result.response.statusCode, 200);
  assert.deepEqual(JSON.parse(result.body), { status: 'ok' });
});

test('unknown API paths return a JSON 404 without a stack trace', async () => {
  const result = await makeRequest('/api/unknown');
  const body = JSON.parse(result.body);

  assert.equal(result.response.statusCode, 404);
  assert.deepEqual(body, {
    error: { code: 'NOT_FOUND', message: 'The requested API route was not found.' },
  });
  assert.equal(result.body.includes(' at '), false);
});

test('malformed JSON returns a JSON 400', async () => {
  const result = await makeRequest('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  }, '{"title":');

  assert.equal(result.response.statusCode, 400);
  assert.deepEqual(JSON.parse(result.body), {
    error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' },
  });
});

test('GET / serves public/index.html', async () => {
  const result = await makeRequest('/');

  assert.equal(result.response.statusCode, 200);
  assert.match(result.response.headers['content-type'], /^text\/html/);
  assert.match(result.body, /<title>Afterglow — Find your next night out<\/title>/);
});

test('path traversal cannot access a file outside public', async () => {
  const result = await makeRequest('/%2e%2e/package.json');

  assert.equal(result.response.statusCode, 404);
  assert.deepEqual(JSON.parse(result.body), {
    error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
  });
  assert.equal(result.body.includes('event-ticketing-capstone'), false);
});
