import assert from 'node:assert/strict';
import test from 'node:test';

const tierlessEvent = { id: 'tierless', title: 'Tierless Test Event', city: 'Lagos', venue: 'Test Venue', date: '2026-12-11T18:00:00+01:00', published: true, tiers: [] };
const boundaryEvent = { id: 'boundary', title: 'Boundary Test Event', city: 'Lagos', venue: 'Test Venue', date: '2026-12-10T23:59:59.999+01:00', published: true, tiers: [{ id: 'boundary-tier', eventId: 'boundary', name: 'Test', priceCents: 1000, capacity: 2, available: 2 }] };
let booking = null;

globalThis.fetch = async (url, options = {}) => {
  const parsed = new URL(url, 'http://localhost');
  if (parsed.pathname === '/api/events') {
    let events = [tierlessEvent, boundaryEvent];
    if (parsed.searchParams.get('q')) events = events.filter((event) => event.title.toLowerCase().includes(parsed.searchParams.get('q').toLowerCase()));
    if (parsed.searchParams.has('maxPriceCents')) events = events.filter((event) => event.tiers.length > 0 && event.tiers[0].priceCents <= Number(parsed.searchParams.get('maxPriceCents')));
    if (parsed.searchParams.get('to')) events = events.filter((event) => new Date(event.date) < new Date(`${parsed.searchParams.get('to')}T00:00:00Z`).setUTCDate(new Date(`${parsed.searchParams.get('to')}T00:00:00Z`).getUTCDate() + 1));
    return new Response(JSON.stringify(events), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (parsed.pathname === '/api/bookings' && options.method === 'POST') {
    booking = { reference: 'TEST-1', status: 'pending', priceCents: 1000, ...JSON.parse(options.body) };
    return new Response(JSON.stringify(booking), { status: 201, headers: { 'content-type': 'application/json' } });
  }
  if (parsed.pathname === '/api/bookings/TEST-1/pay') {
    booking.status = 'paid';
    return new Response(JSON.stringify(booking), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }), { status: 404, headers: { 'content-type': 'application/json' } });
};

const { listEvents, createBooking, pay } = await import('../public/js/api.js?frontend-tests');

test('maximum-price filtering excludes tierless events without changing unfiltered results', async () => {
  assert.equal((await listEvents({ q: 'Tierless Test Event' })).length, 1);
  assert.equal((await listEvents({ q: 'Tierless Test Event', maxPriceCents: 10000 })).length, 0);
});

test('the selected end date includes timestamps through the end of that day', async () => {
  assert.equal((await listEvents({ q: 'Boundary Test Event', to: '2026-12-10' })).length, 1);
});

test('pay changes a pending booking to paid', async () => {
  const created = await createBooking({ eventId: 'boundary', tierId: 'boundary-tier', customerName: 'Test', quantity: 1 });
  const paid = await pay(created.reference, { token: 'tok_success' });
  assert.equal(paid.status, 'paid');
});
