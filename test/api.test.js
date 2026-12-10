import assert from 'node:assert/strict';
import test from 'node:test';
import { request } from 'node:http';
import { createApp } from '../src/http/app.js';

let server;
let port;

test.before(async () => {
  server = createApp();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

test.after(async () => {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

function makeRequest(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const requestMessage = request({
      hostname: '127.0.0.1',
      port,
      path,
      method,
      headers: body === undefined ? headers : { ...headers, 'Content-Type': 'application/json' },
    }, (response) => {
      let rawBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { rawBody += chunk; });
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        body: rawBody === '' ? undefined : JSON.parse(rawBody),
      }));
    });
    requestMessage.on('error', reject);
    if (body !== undefined) requestMessage.end(JSON.stringify(body));
    else requestMessage.end();
  });
}

async function createEventAndTier({ userId = 'organizer-1', details = {}, publish = true } = {}) {
  const eventResponse = await makeRequest('POST', '/api/events', {
    title: 'Build 4 Concert',
    city: 'Lagos',
    venue: 'Civic Center',
    date: '2026-12-20',
    ...details,
  }, { 'x-user-id': userId });
  assert.equal(eventResponse.statusCode, 201);

  const event = eventResponse.body;
  const tierResponse = await makeRequest('POST', `/api/events/${event.id}/tiers`, {
    name: 'General',
    priceCents: 5000,
    capacity: 10,
  }, { 'x-user-id': userId });
  assert.equal(tierResponse.statusCode, 201);

  if (publish) {
    const publishResponse = await makeRequest(
      'POST',
      `/api/events/${event.id}/publish`,
      undefined,
      { 'x-user-id': userId },
    );
    assert.equal(publishResponse.statusCode, 200);
  }

  return { event, tier: tierResponse.body };
}

async function createBooking({ userId = 'attendee-1', eventId, tierId, quantity = 1 } = {}) {
  const response = await makeRequest('POST', '/api/bookings', {
    eventId,
    tierId,
    customerName: userId,
    quantity,
  }, { 'x-user-id': userId });
  assert.equal(response.statusCode, 201);
  return response.body;
}

function assertErrorResponse(response, statusCode, code) {
  assert.equal(response.statusCode, statusCode);
  assert.deepEqual(Object.keys(response.body), ['error']);
  assert.deepEqual(Object.keys(response.body.error), ['code', 'message']);
  assert.equal(response.body.error.code, code);
}

test('creates events and tiers through the API', async () => {
  const { event, tier } = await createEventAndTier({ publish: false });

  assert.equal(event.published, false);
  assert.equal(tier.eventId, event.id);
});

test('uses x-user-id for event ownership instead of a body organizerId', async () => {
  const response = await makeRequest('POST', '/api/events', {
    title: 'Authenticated Organizer Event',
    city: 'Lagos',
    venue: 'Civic Center',
    date: '2026-12-20',
    organizerId: 'untrusted-body-user',
  }, { 'x-user-id': 'authenticated-organizer' });

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.organizerId, 'authenticated-organizer');
});

test('publishes, unpublishes, and lists only published events', async () => {
  const published = await createEventAndTier({ details: { title: 'Published Event' } });
  const unpublished = await createEventAndTier({
    details: { title: 'Unpublished Event' },
    publish: false,
  });

  let response = await makeRequest('GET', '/api/events');
  assert.equal(response.statusCode, 200);
  assert.ok(response.body.some((event) => event.id === published.event.id));
  assert.equal(response.body.some((event) => event.id === unpublished.event.id), false);

  response = await makeRequest(
    'POST',
    `/api/events/${published.event.id}/unpublish`,
    undefined,
    { 'x-user-id': 'organizer-1' },
  );
  assert.equal(response.statusCode, 200);

  response = await makeRequest('GET', '/api/events');
  assert.equal(response.body.some((event) => event.id === published.event.id), false);
});

test('searches, filters and sorts published events', async () => {
  await createEventAndTier({
    details: { title: 'Lagos Jazz', city: 'Lagos', date: '2026-12-30' },
  });
  await createEventAndTier({
    details: { title: 'Abuja Rock', city: 'Abuja', date: '2026-12-10' },
  });

  let response = await makeRequest('GET', '/api/events?q=Jazz&sort=date');
  assert.deepEqual(response.body.map((event) => event.title), ['Lagos Jazz']);

  response = await makeRequest('GET', '/api/events?city=Abuja&maxPriceCents=5000');
  assert.deepEqual(response.body.map((event) => event.title), ['Abuja Rock']);

  response = await makeRequest('GET', '/api/events?sort=date');
  const titles = response.body.map((event) => event.title);
  assert.ok(titles.indexOf('Abuja Rock') < titles.indexOf('Lagos Jazz'));
});

test('books tickets successfully from a published event', async () => {
  const { event, tier } = await createEventAndTier();
  const booking = await createBooking({ eventId: event.id, tierId: tier.id });

  assert.equal(booking.status, 'pending');
  assert.equal(booking.quantity, 1);
  assert.equal(booking.priceCents, 5000);
});

test('rejects booking an unpublished event', async () => {
  const { event, tier } = await createEventAndTier({ publish: false });
  const response = await makeRequest('POST', '/api/bookings', {
    eventId: event.id,
    tierId: tier.id,
    customerName: 'attendee-1',
    quantity: 1,
  }, { 'x-user-id': 'attendee-1' });

  assertErrorResponse(response, 409, 'INVALID_STATE');
});

test('pays for a booking successfully', async () => {
  const { event, tier } = await createEventAndTier();
  const booking = await createBooking({ eventId: event.id, tierId: tier.id });
  const response = await makeRequest('POST', `/api/bookings/${booking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'attendee-1' });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.status, 'paid');
});

test('declined payment leaves a booking pending and permits retry', async () => {
  const { event, tier } = await createEventAndTier();
  const booking = await createBooking({ eventId: event.id, tierId: tier.id });
  let response = await makeRequest('POST', `/api/bookings/${booking.reference}/pay`, {
    token: 'tok_declined',
  }, { 'x-user-id': 'attendee-1' });

  assertErrorResponse(response, 402, 'PAYMENT_DECLINED');

  response = await makeRequest('POST', `/api/bookings/${booking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'attendee-1' });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.status, 'paid');
});

test('cancelled and already-paid bookings cannot be paid again', async () => {
  const { event, tier } = await createEventAndTier();
  const cancelledBooking = await createBooking({ eventId: event.id, tierId: tier.id });
  await makeRequest(
    'POST',
    `/api/bookings/${cancelledBooking.reference}/cancel`,
    undefined,
    { 'x-user-id': 'attendee-1' },
  );

  let response = await makeRequest('POST', `/api/bookings/${cancelledBooking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'attendee-1' });
  assertErrorResponse(response, 409, 'INVALID_TRANSITION');

  const paidBooking = await createBooking({ eventId: event.id, tierId: tier.id });
  await makeRequest('POST', `/api/bookings/${paidBooking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'attendee-1' });
  response = await makeRequest('POST', `/api/bookings/${paidBooking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'attendee-1' });
  assertErrorResponse(response, 409, 'INVALID_TRANSITION');
});

test('a user cannot pay for or cancel another user booking', async () => {
  const { event, tier } = await createEventAndTier();
  const booking = await createBooking({ eventId: event.id, tierId: tier.id, userId: 'owner-1' });

  let response = await makeRequest('POST', `/api/bookings/${booking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'other-user' });
  assertErrorResponse(response, 403, 'FORBIDDEN');

  response = await makeRequest(
    'POST',
    `/api/bookings/${booking.reference}/cancel`,
    undefined,
    { 'x-user-id': 'other-user' },
  );
  assertErrorResponse(response, 403, 'FORBIDDEN');
});

test('paid bookings cannot be cancelled', async () => {
  const { event, tier } = await createEventAndTier();
  const booking = await createBooking({ eventId: event.id, tierId: tier.id });
  await makeRequest('POST', `/api/bookings/${booking.reference}/pay`, {
    token: 'tok_success',
  }, { 'x-user-id': 'attendee-1' });

  const response = await makeRequest(
    'POST',
    `/api/bookings/${booking.reference}/cancel`,
    undefined,
    { 'x-user-id': 'attendee-1' },
  );
  assertErrorResponse(response, 409, 'INVALID_TRANSITION');
});

test('pending bookings can be cancelled', async () => {
  const { event, tier } = await createEventAndTier();
  const booking = await createBooking({ eventId: event.id, tierId: tier.id });
  const response = await makeRequest(
    'POST',
    `/api/bookings/${booking.reference}/cancel`,
    undefined,
    { 'x-user-id': 'attendee-1' },
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.status, 'cancelled');
});

test('rejects missing identity and invalid input with consistent errors', async () => {
  let response = await makeRequest('POST', '/api/events', {
    title: 'No Identity Event',
  });
  assertErrorResponse(response, 401, 'AUTH_REQUIRED');

  response = await makeRequest('POST', '/api/events', {
    title: 'Invalid Event',
    city: 'Lagos',
    venue: 'Civic Center',
    date: 'not-a-date',
  }, { 'x-user-id': 'organizer-1' });
  assertErrorResponse(response, 400, 'VALIDATION');
});
