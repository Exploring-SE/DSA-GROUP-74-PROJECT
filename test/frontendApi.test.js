import assert from 'node:assert/strict';
import test from 'node:test';
import { mockEvents } from '../public/js/mockData.js';

const tierlessEvent = {
  id: 'frontend-test-tierless',
  title: 'Tierless Test Event',
  category: 'Test',
  city: 'Lagos',
  venue: 'Test Venue',
  date: '2026-12-11T18:00:00+01:00',
  description: 'Test event',
  imageUrl: '',
  published: true,
  tiers: [],
};
const boundaryEvent = {
  id: 'frontend-test-boundary',
  title: 'Boundary Test Event',
  category: 'Test',
  city: 'Lagos',
  venue: 'Test Venue',
  date: '2026-12-10T23:59:59.999+01:00',
  description: 'Test event',
  imageUrl: '',
  published: true,
  tiers: [{ id: 'frontend-test-boundary-tier', eventId: 'frontend-test-boundary', name: 'Test', priceCents: 1000, capacity: 2, available: 2 }],
};

mockEvents.push(tierlessEvent, boundaryEvent);
const { listEvents, createBooking, pay } = await import('../public/js/api.js?frontend-tests');

test('maximum-price filtering excludes tierless events without changing unfiltered results', async () => {
  const unfiltered = await listEvents({ q: 'Tierless Test Event' });
  const filtered = await listEvents({ q: 'Tierless Test Event', maxPriceCents: 10000 });

  assert.equal(unfiltered.length, 1);
  assert.equal(filtered.length, 0);
});

test('the selected end date includes timestamps through the end of that day', async () => {
  const results = await listEvents({ q: 'Boundary Test Event', to: '2026-12-10' });

  assert.equal(results.length, 1);
});

test('pay rejects an already-paid booking without changing its status', async () => {
  const booking = await createBooking({
    eventId: 'event-lagos-jazz',
    tierId: 'tier-lagos-jazz-standard',
    customerName: 'Frontend Test',
    quantity: 1,
  });
  const paidBooking = await pay(booking.reference, { token: 'tok_success' });

  await assert.rejects(
    () => pay(booking.reference, { token: 'tok_success' }),
    (error) => error.code === 'ALREADY_PAID' && error.message.includes('already been paid')
  );
  assert.equal(paidBooking.status, 'paid');
});
