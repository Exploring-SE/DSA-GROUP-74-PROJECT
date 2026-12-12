import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createApp } from '../src/http/app.js';
import { createRateLimiter } from '../src/lib/rateLimit.js';
import { signTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';
import { signToken } from '../src/lib/token.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createDatabaseConnection } from '../src/db/connection.js';
import { createQrScanner } from '../public/js/qrScanner.js';

const AUTH_SECRET = 'build9-login-test-only';
const TICKET_SECRET = 'build9-ticket-test-only';
process.env.AUTH_TOKEN_SECRET = AUTH_SECRET;
process.env.TICKET_TOKEN_SECRET = TICKET_SECRET;

test('ticket payload carries only a booking reference and issue time', () => {
  const token = signTicketToken('ABCD2345', 123);
  assert.deepEqual(verifyTicketToken(token), { reference: 'ABCD2345', iat: 123 });
  assert.deepEqual(JSON.parse(Buffer.from(token.split('.')[0], 'base64url')), {
    reference: 'ABCD2345', iat: 123,
  });
});

test('rejects edits, fabricated signatures, malformed input, and missing fields', () => {
  const [encoded, signature] = signTicketToken('ABCD2345', 123).split('.');
  const changed = Buffer.from(JSON.stringify({ reference: 'WXYZ2345', iat: 123 })).toString('base64url');
  const missing = Buffer.from(JSON.stringify({ reference: 'ABCD2345' })).toString('base64url');
  const missingSignature = createHmac('sha256', TICKET_SECRET).update(missing).digest('base64url');
  const fakeSignature = Buffer.alloc(32, 255).toString('base64url');
  for (const value of [
    `${changed}.${signature}`,
    `${encoded}.${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`,
    `${encoded}.${fakeSignature}`, `${encoded}.A`, `${missing}.${missingSignature}`,
    null, 'anything', 'a.b.c', 'a.====',
  ]) {
    assert.throws(() => verifyTicketToken(value), { code: 'INVALID' });
  }
});

test('validation fails with another secret or missing or shared secret configuration', () => {
  const token = signTicketToken('ABCD2345');
  try {
    process.env.TICKET_TOKEN_SECRET = 'different-test-secret';
    assert.throws(() => verifyTicketToken(token), { code: 'INVALID' });
    delete process.env.TICKET_TOKEN_SECRET;
    assert.throws(() => signTicketToken('ABCD2345'), { code: 'CONFIGURATION' });
    assert.throws(() => verifyTicketToken(token), { code: 'CONFIGURATION' });
    process.env.TICKET_TOKEN_SECRET = AUTH_SECRET;
    assert.throws(() => signTicketToken('ABCD2345'), { code: 'CONFIGURATION' });
  } finally {
    process.env.TICKET_TOKEN_SECRET = TICKET_SECRET;
  }
});

test('attendee tickets keep the signed token out of visible page text', () => {
  const ticketsScript = readFileSync(new URL('../public/js/pages/tickets.js', import.meta.url), 'utf8');
  assert.match(ticketsScript, /Copy ticket code/);
  assert.match(ticketsScript, /navigator\.clipboard\?\.writeText/);
  assert.match(ticketsScript, /document\.execCommand\?\.\('copy'\)/);
  assert.match(ticketsScript, /aria-hidden/);
  assert.match(ticketsScript, /ticket-qr-host/);
  assert.match(ticketsScript, /host\.style\.height = ['"]100%['"]/);
  assert.doesNotMatch(ticketsScript, /className: ['"]ticket-token['"]/);
});

test('staff check-in exposes a camera fallback, clear result panel, and review submit', () => {
  const checkinPage = readFileSync(new URL('../public/checkin.html', import.meta.url), 'utf8');
  const checkinScript = readFileSync(new URL('../public/js/pages/checkin.js', import.meta.url), 'utf8');
  const scannerScript = readFileSync(new URL('../public/js/qrScanner.js', import.meta.url), 'utf8');
  for (const id of ['scan-button', 'stop-scan-button', 'camera-preview', 'ticket-token', 'checkin-submit', 'checkin-result', 'checkin-next']) {
    assert.match(checkinPage, new RegExp(`id="${id}"`));
  }
  assert.match(checkinPage, /src="\/js\/jsQR\.js"/);
  assert.doesNotMatch(checkinScript, /BarcodeDetector/);
  assert.match(checkinScript, /createQrScanner/);
  assert.match(checkinScript, /globalThis\.jsQR/);
  assert.match(checkinScript, /getImageData/);
  assert.match(scannerScript, /getUserMedia/);
  assert.match(scannerScript, /facingMode: \{ ideal: ['"]environment['"] \}/);
  assert.match(checkinScript, /pagehide/);
  assert.match(scannerScript, /onDetected/);
  assert.match(scannerScript, /track\.stop/);
  assert.match(checkinScript, /token\.value = value/);
  assert.match(checkinScript, /Ticket admitted/);
  assert.match(checkinScript, /Check-in complete/);
  assert.match(checkinScript, /checkInTicket/);
});

test('the remaining pages expose the shared responsive experience surfaces', () => {
  const stylesheet = readFileSync(new URL('../public/css/styles.css', import.meta.url), 'utf8');
  const pageMarkup = ['login.html', 'organizer.html', 'tickets.html', 'event.html', 'index.html']
    .map((file) => readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8'))
    .join('\n');
  for (const className of ['auth-layout', 'dashboard-card', 'ticket-grid', 'event-layout', 'filter-bar']) {
    assert.match(pageMarkup, new RegExp(className));
  }
  assert.match(stylesheet, /@media \(max-width: 920px\)/);
  assert.match(stylesheet, /@media \(max-width: 760px\)/);
  assert.match(stylesheet, /@media \(max-width: 430px\)/);
  assert.match(stylesheet, /input, select \{ font-size: 16px; \}/);
});

test('the bundled QR decoder loads in a browser context and rejects an empty frame', () => {
  const source = readFileSync(new URL('../public/js/jsQR.js', import.meta.url), 'utf8');
  const context = { self: {} };
  vm.runInNewContext(source, context);
  assert.equal(typeof context.self.jsQR, 'function');
  assert.equal(context.self.jsQR(new Uint8ClampedArray(4), 1, 1), null);
});

test('QR scanner requests the rear camera, prevents duplicate starts, and cleans up after detection', async () => {
  const video = { hidden: true, srcObject: null, play: async () => {} };
  const track = { stopped: 0, stop() { this.stopped += 1; } };
  const stream = { getTracks: () => [track] };
  let resolveCamera;
  let frame;
  let calls = 0;
  let detected;
  const scanner = createQrScanner({
    video,
    mediaDevices: {
      getUserMedia: (constraints) => {
        calls += 1;
        assert.deepEqual(constraints, { video: { facingMode: { ideal: 'environment' } }, audio: false });
        return new Promise((resolve) => { resolveCamera = resolve; });
      },
    },
    decoder: () => ' signed-ticket-token ',
    requestFrame: (callback) => { frame = callback; return 1; },
    cancelFrame: () => {},
    onDetected: (value) => { detected = value; },
  });

  const firstStart = scanner.start();
  assert.equal(await scanner.start(), false);
  resolveCamera(stream);
  assert.equal(await firstStart, true);
  assert.equal(calls, 1);
  assert.equal(video.hidden, false);
  await frame();
  assert.equal(detected, 'signed-ticket-token');
  assert.equal(scanner.running, false);
  assert.equal(track.stopped, 1);
  assert.equal(video.srcObject, null);
});

test('QR scanner ignores empty content, supports manual fallback, and stops on request', async () => {
  const video = { hidden: true, srcObject: null, play: async () => {} };
  const track = { stopped: 0, stop() { this.stopped += 1; } };
  let frame;
  let detected = 0;
  const scanner = createQrScanner({
    video,
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) },
    decoder: () => '  ',
    requestFrame: (callback) => { frame = callback; return 1; },
    cancelFrame: () => {},
    onDetected: () => { detected += 1; },
  });

  assert.equal(await scanner.start(), true);
  await frame();
  assert.equal(detected, 0);
  assert.equal(scanner.running, true);
  scanner.stop();
  assert.equal(track.stopped, 1);
  assert.equal(video.srcObject, null);
});

const directory = mkdtempSync(join(tmpdir(), 'build9-'));
const databasePath = join(directory, 'tickets.sqlite');
let database;
let repository;
let server;
let baseUrl;
let now = 0;

test.before(async () => {
  database = createDatabaseConnection(databasePath);
  database.exec(`
    INSERT INTO users (id, role) VALUES ('attendee', 'attendee'), ('other', 'attendee'),
        ('staff', 'staff'), ('staff-two', 'staff'), ('organizer', 'organizer');
    INSERT INTO events (id, title, city, venue, date, published)
      VALUES ('event-a', 'Concert', 'Lagos', 'Hall', '2099-01-01', 1),
             ('event-b', 'Another concert', 'Lagos', 'Hall', '2099-01-02', 1);
    INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity)
      VALUES ('tier-a', 'event-a', 'General', 1000, 20);
  `);
  const insert = database.prepare(`
    INSERT INTO bookings (id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status)
      VALUES (?, ?, 'event-a', 'tier-a', 'attendee', 'Private Fixture', 1, 1000, ?)
  `);
  for (const [ref, state] of [
    ['PAID', 'paid'], ['RACE', 'paid'], ['WRONGEVENT', 'paid'], ['PENDING', 'pending'],
    ['CANCELLED', 'cancelled'], ['REFUNDED', 'refunded'],
  ]) insert.run(ref, ref, state);
  repository = createSqliteRepository(databasePath);
  server = createApp({
    repository,
    loginLimit: createRateLimiter({ limit: 2, windowMs: 1000, now: () => now }),
    checkinLimit: createRateLimiter({ limit: 20, windowMs: 1000, now: () => now }),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  database.close();
  // The production repository owns a long-lived connection. Close it in fixture teardown.
  repository.close();
  rmSync(directory, { recursive: true });
});

async function api(path, { role, user = role, body, ...headers } = {}) {
  if (role) headers.Authorization = `Bearer ${signToken({ userId: user, role })}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

function scan(reference, { role = 'staff', user = role, eventId = 'event-a', token = signTicketToken(reference) } = {}) {
  return api('/api/checkin', { role, user, body: { token, eventId } });
}

test('only the owner of a paid booking can request its private ticket', async () => {
  const path = '/api/bookings/PAID/ticket';
  const result = await api(path, { role: 'attendee' });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(verifyTicketToken(result.body.token).reference, 'PAID');
  assert.equal((await api(path, { role: 'attendee', user: 'other' })).status, 404);
  assert.equal((await api('/api/bookings/PENDING/ticket', { role: 'attendee' })).status, 409);
  assert.equal((await api(path)).status, 401);
});

test('paid check-in records an ISO time and a duplicate returns the unchanged time', async () => {
  const result = await scan('PAID');
  assert.equal(result.status, 200);
  assert.equal(new Date(result.body.checkedInAt).toISOString(), result.body.checkedInAt);
  const duplicate = await scan('PAID');
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'DUPLICATE');
  assert.equal(duplicate.body.error.checkedInAt, result.body.checkedInAt);
  const stored = await repository.getBookingByReference('PAID');
  assert.equal(stored.status, 'checked_in');
  assert.equal(stored.checkedInAt, result.body.checkedInAt);
});

test('two concurrent HTTP scans of the same SQLite record admit exactly one', async () => {
  const token = signTicketToken('RACE');
  const results = await Promise.all([scan('RACE', { token }), scan('RACE', { token, user: 'staff-two' })]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  const success = results.find((result) => result.status === 200);
  const duplicate = results.find((result) => result.status === 409);
  assert.equal(duplicate.body.error.code, 'DUPLICATE');
  assert.equal(duplicate.body.error.checkedInAt, success.body.checkedInAt);
  const row = database.prepare('SELECT status, checked_in_at FROM bookings WHERE reference = ?').get('RACE');
  assert.equal(row.status, 'checked_in');
  assert.equal(row.checked_in_at, success.body.checkedInAt);
});

test('wrong event, invalid, unpaid, cancelled and refunded scans leave bookings untouched', async () => {
  const cases = [
    ['WRONGEVENT', { eventId: 'event-b' }, 'WRONG_EVENT', 'paid'],
    ['WRONGEVENT', { token: 'not-signed' }, 'INVALID', 'paid'],
    ['MISSING', {}, 'INVALID', undefined],
    ['PENDING', {}, 'UNPAID', 'pending'],
    ['CANCELLED', {}, 'CANCELLED', 'cancelled'],
    ['REFUNDED', {}, 'REFUNDED', 'refunded'],
  ];
  for (const [reference, options, code, state] of cases) {
    const result = await scan(reference, options);
    assert.equal(result.status, code === 'INVALID' ? 400 : 409);
    assert.equal(result.body.error.code, code);
    const booking = await repository.getBookingByReference(reference);
    assert.equal(booking?.status, state);
    assert.equal(booking?.checkedInAt, undefined);
  }
  assert.equal((await scan('WRONGEVENT', { eventId: '' })).status, 400);
});

test('check-in requires staff authorization', async () => {
  assert.equal((await scan('WRONGEVENT', { role: null })).status, 401);
  for (const role of ['attendee', 'organizer']) {
    const result = await scan('WRONGEVENT', { role });
    assert.equal(result.status, 403);
    assert.equal(result.body.error.code, 'FORBIDDEN');
  }
});

test('static and API responses carry strict security headers', async () => {
  for (const path of ['/tickets.html', '/api/events', '/api/unknown']) {
    const response = await fetch(baseUrl + path);
    const csp = response.headers.get('Content-Security-Policy');
    assert.match(csp, /script-src 'self'/);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    await response.text();
  }
});

test('oversized check-in bodies are rejected before application processing', async () => {
  const result = await api('/api/checkin', {
    role: 'staff', body: { eventId: 'event-a', token: 'A'.repeat(70_000) },
  });
  assert.equal(result.status, 413);
  assert.equal(result.body.error.code, 'BODY_TOO_LARGE');
});

test('login and check-in have independent rate limits, ignore forwarded IPs and expire', async () => {
  const login = (ip) => api('/api/auth/login/?q=1', {
    body: { email: 'missing@example.com', password: 'wrong' },
    'X-Forwarded-For': ip,
  });
  assert.equal((await login('192.0.2.1')).status, 401);
  assert.equal((await login('192.0.2.2')).status, 401);
  const limited = await login('192.0.2.3');
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, 'RATE_LIMITED');
  assert.equal(limited.headers.get('Retry-After'), '1');
  assert.equal((await scan('PENDING')).body.error.code, 'UNPAID');
  let scanResult;
  for (let i = 0; i < 21; i += 1) scanResult = await scan('PENDING');
  assert.equal(scanResult.status, 429);
  now += 1000;
  assert.equal((await login('192.0.2.3')).status, 401);
  assert.equal((await scan('PENDING')).body.error.code, 'UNPAID');
});
