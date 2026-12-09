import assert from 'node:assert/strict';
import test from 'node:test';
import { DomainError } from '../src/domain/errors.js';
import { searchEvents } from '../src/domain/eventSearch.js';
import {
  addTier,
  bookTickets,
  cancelBooking,
  createEvent,
  createStore,
  listEventSummaries,
  publishEvent,
  unpublishEvent,
} from '../src/domain/inventory.js';

function createEventDetails(changes = {}) {
  return {
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'Civic Center',
    date: '2026-12-05',
    ...changes,
  };
}

function assertErrorCode(action, code) {
  assert.throws(action, (error) => error instanceof DomainError && error.code === code);
}

function createPublishedEvent(store, capacity, priceCents = 5000) {
  const event = createEvent(store, createEventDetails());
  const tier = addTier(store, event.id, { name: 'General', priceCents, capacity });
  publishEvent(store, event.id);
  return { event, tier };
}

function createBooking(store, capacity = 2) {
  const { event, tier } = createPublishedEvent(store, capacity);
  const booking = bookTickets(store, {
    eventId: event.id,
    tierId: tier.id,
    customerName: 'Customer',
    quantity: 1,
  });
  return { booking, tier };
}

test('S02: valid events receive an id, are drafts, and are hidden publicly', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());

  assert.ok(event.id);
  assert.equal(event.published, false);
  assert.deepEqual(listEventSummaries(store), []);
  assert.equal(listEventSummaries(store, { publishedOnly: false })[0].id, event.id);
});

test('S02: missing title or city and invalid dates return VALIDATION without saving', () => {
  for (const details of [
    createEventDetails({ title: '' }),
    createEventDetails({ city: '' }),
    createEventDetails({ date: '2026-02-31' }),
    createEventDetails({ date: 'December 5, 2026' }),
  ]) {
    const store = createStore();
    assertErrorCode(() => createEvent(store, details), 'VALIDATION');
    assert.equal(store.events.size, 0);
  }
});

test('S03: a tier stores whole-cent price, capacity, and all seats as available', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());
  const tier = addTier(store, event.id, {
    name: 'General',
    priceCents: 500000,
    capacity: 100,
  });

  assert.equal(tier.priceCents, 500000);
  assert.equal(tier.capacity - tier.available, 0);
  assert.equal(tier.available, 100);
});

test('S03: fractional prices and capacities below one return VALIDATION', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());

  assertErrorCode(
    () => addTier(store, event.id, { name: 'General', priceCents: 10.5, capacity: 10 }),
    'VALIDATION',
  );
  assertErrorCode(
    () => addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 0 }),
    'VALIDATION',
  );
  assert.equal(store.tiers.size, 0);
});

test('S03: adding a tier to an unknown event returns NOT_FOUND', () => {
  const store = createStore();

  assertErrorCode(
    () => addTier(store, 'missing-event', { name: 'General', priceCents: 100, capacity: 10 }),
    'NOT_FOUND',
  );
  assert.equal(store.tiers.size, 0);
});

test('Publishing without tiers returns INVALID_STATE and keeps the event a hidden draft', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());

  assertErrorCode(() => publishEvent(store, event.id), 'INVALID_STATE');
  assert.equal(event.published, false);
  assert.deepEqual(listEventSummaries(store), []);
});

test('S04: publishing a complete event makes it published, visible, and searchable', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());
  addTier(store, event.id, { name: 'General', priceCents: 5000, capacity: 10 });

  publishEvent(store, event.id);
  assert.equal(event.published, true);
  assert.deepEqual(
    searchEvents(listEventSummaries(store), { q: 'LAGOS TECH' }, 'date').map((item) => item.id),
    [event.id],
  );
});

test('S04: unpublishing a published event hides it from public listings and search', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());
  addTier(store, event.id, { name: 'General', priceCents: 5000, capacity: 10 });
  publishEvent(store, event.id);

  unpublishEvent(store, event.id);
  assert.equal(event.published, false);
  assert.deepEqual(listEventSummaries(store), []);
  assert.deepEqual(searchEvents(listEventSummaries(store), { q: 'LAGOS TECH' }, 'date'), []);
});

test('S04: publishing with missing required details returns a helpful VALIDATION error', () => {
  const store = createStore();
  const event = createEvent(store, createEventDetails());
  addTier(store, event.id, { name: 'General', priceCents: 5000, capacity: 10 });
  event.title = '';
  event.date = 'not-a-date';
  event.city = '';
  event.venue = '';

  assert.throws(
    () => publishEvent(store, event.id),
    (error) =>
      error instanceof DomainError &&
      error.code === 'VALIDATION' &&
      error.message.includes('title') &&
      error.message.includes('date') &&
      error.message.includes('city') &&
      error.message.includes('venue'),
  );
  assert.equal(event.published, false);
});

test('S06: booking two of three seats is pending, priced in cents, and leaves one seat', () => {
  const store = createStore();
  const { event, tier } = createPublishedEvent(store, 3);
  const booking = bookTickets(store, {
    eventId: event.id,
    tierId: tier.id,
    customerName: 'Customer',
    quantity: 2,
  });

  assert.equal(booking.status, 'pending');
  assert.equal(booking.quantity, 2);
  assert.equal(booking.priceCents, tier.priceCents * 2);
  assert.ok(Number.isSafeInteger(booking.priceCents));
  assert.equal(tier.available, 1);
});

test('S06: SOLD_OUT leaves availability and booking records unchanged', () => {
  const store = createStore();
  const { event, tier } = createPublishedEvent(store, 1);
  bookTickets(store, {
    eventId: event.id,
    tierId: tier.id,
    customerName: 'First customer',
    quantity: 1,
  });
  const bookingCount = store.bookings.size;
  const referenceCount = store.bookingsByReference.size;

  assertErrorCode(
    () => bookTickets(store, {
      eventId: event.id,
      tierId: tier.id,
      customerName: 'Second customer',
      quantity: 1,
    }),
    'SOLD_OUT',
  );
  assert.equal(tier.available, 0);
  assert.equal(store.bookings.size, bookingCount);
  assert.equal(store.bookingsByReference.size, referenceCount);
});

test('S06: zero, negative, fractional, and over-limit quantities return VALIDATION', () => {
  const store = createStore();
  const { event, tier } = createPublishedEvent(store, 20);

  for (const quantity of [0, -1, 1.5, 11]) {
    assertErrorCode(
      () => bookTickets(store, {
        eventId: event.id,
        tierId: tier.id,
        customerName: 'Customer',
        quantity,
      }),
      'VALIDATION',
    );
  }

  assert.equal(tier.available, 20);
  assert.equal(store.bookings.size, 0);
});

test('cancelling a pending booking restores inventory and changes its status', () => {
  const store = createStore();
  const { booking, tier } = createBooking(store);

  cancelBooking(store, booking.id);

  assert.equal(booking.status, 'cancelled');
  assert.equal(tier.available, tier.capacity);
});

test('cancelling an already-cancelled booking preserves its existing error behaviour', () => {
  const store = createStore();
  const { booking, tier } = createBooking(store);
  cancelBooking(store, booking.id);
  const availableAfterFirstCancellation = tier.available;

  assertErrorCode(() => cancelBooking(store, booking.id), 'ALREADY_CANCELLED');
  assert.equal(booking.status, 'cancelled');
  assert.equal(tier.available, availableAfterFirstCancellation);
});

for (const terminalStatus of ['refunded', 'checked_in']) {
  test(`${terminalStatus} bookings cannot be cancelled or restore inventory`, () => {
    const store = createStore();
    const { booking, tier } = createBooking(store);
    booking.status = terminalStatus;
    const availableBeforeCancellation = tier.available;

    assertErrorCode(() => cancelBooking(store, booking.id), 'INVALID_TRANSITION');
    assert.equal(booking.status, terminalStatus);
    assert.equal(tier.available, availableBeforeCancellation);
  });
}
