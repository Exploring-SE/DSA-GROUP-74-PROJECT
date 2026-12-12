import { DomainError } from './errors.js';
import { assertTransition } from './bookingStateMachine.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2}))?$/;

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;

  const timestamp = Date.parse(value);
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const calendarDate = new Date(value.slice(0, 10) + 'T00:00:00.000Z');

  return (
    Number.isFinite(timestamp) &&
    calendarDate.getUTCFullYear() === year &&
    calendarDate.getUTCMonth() === month - 1 &&
    calendarDate.getUTCDate() === day
  );
}

function requireStore(store) {
  if (
    !store ||
    !(store.events instanceof Map) ||
    !(store.tiers instanceof Map) ||
    !(store.bookings instanceof Map) ||
    !(store.bookingsByReference instanceof Map) ||
    !(store.waitlists instanceof Map)
  ) {
    throw new DomainError('Store must be created with createStore().', 'VALIDATION');
  }
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError(label + ' is required.', 'VALIDATION');
  }
}

function requireDetails(details, label) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    throw new DomainError(label + ' must be an object.', 'VALIDATION');
  }
}

function requireRecord(records, id, label) {
  requireText(id, label + ' ID');
  const record = records.get(id);
  if (!record) throw new DomainError(label + ' was not found.', 'NOT_FOUND');
  return record;
}

function requireTier(store, eventId, tierId) {
  requireRecord(store.events, eventId, 'Event');
  const tier = requireRecord(store.tiers, tierId, 'Tier');
  if (tier.eventId !== eventId) {
    throw new DomainError('Tier was not found for this event.', 'NOT_FOUND');
  }
  return tier;
}

export function createStore() {
  return {
    events: new Map(),
    tiers: new Map(),
    bookings: new Map(),
    bookingsByReference: new Map(),
    waitlists: new Map(),
  };
}

export function createEvent(store, details) {
  requireStore(store);
  requireDetails(details, 'Event details');
  const { title, city, venue, date } = details;
  requireText(title, 'Title');
  requireText(city, 'City');
  requireText(venue, 'Venue');
  if (!isValidIsoDate(date)) {
    throw new DomainError('Date must be a valid ISO date string.', 'VALIDATION');
  }

  const event = { id: newId(), title, city, venue, date, published: false };
  store.events.set(event.id, event);
  return event;
}

export function publishEvent(store, eventId) {
  requireStore(store);
  const event = requireRecord(store.events, eventId, 'Event');
  const missingFields = [];

  if (typeof event.title !== 'string' || event.title.trim() === '') {
    missingFields.push('title');
  }
  if (!isValidIsoDate(event.date)) {
    missingFields.push('date');
  }
  if (typeof event.city !== 'string' || event.city.trim() === '') {
    missingFields.push('city');
  }
  if (typeof event.venue !== 'string' || event.venue.trim() === '') {
    missingFields.push('venue');
  }
  if (missingFields.length > 0) {
    throw new DomainError(
      'Event cannot be published. Complete the following required fields: ' +
        missingFields.join(', ') +
        '.',
      'VALIDATION',
    );
  }

  const hasTiers = [...store.tiers.values()].some((tier) => tier.eventId === eventId);
  if (!hasTiers) {
    throw new DomainError(
      'An event needs at least one ticket tier before it can be published.',
      'INVALID_STATE',
    );
  }

  event.published = true;
  return event;
}

export function unpublishEvent(store, eventId) {
  requireStore(store);
  const event = requireRecord(store.events, eventId, 'Event');
  event.published = false;
  return event;
}

export function listEventSummaries(store, { publishedOnly = true } = {}) {
  requireStore(store);
  const summaries = [];

  for (const event of store.events.values()) {
    if (publishedOnly && !event.published) continue;

    const tiers = [];
    for (const tier of store.tiers.values()) {
      if (tier.eventId === event.id) tiers.push({ ...tier });
    }

    summaries.push({ ...event, tiers });
  }

  return summaries;
}

export function addTier(store, eventId, details) {
  requireStore(store);
  requireRecord(store.events, eventId, 'Event');
  requireDetails(details, 'Tier details');
  const { name, priceCents, capacity } = details;
  requireText(name, 'Tier name');
  if (!Number.isSafeInteger(priceCents) || priceCents < 0) {
    throw new DomainError('Price must be a nonnegative whole number of cents.', 'VALIDATION');
  }
  if (!Number.isSafeInteger(capacity) || capacity < 1) {
    throw new DomainError('Capacity must be a positive whole number.', 'VALIDATION');
  }

  const tier = { id: newId(), eventId, name, priceCents, capacity, available: capacity };
  store.tiers.set(tier.id, tier);
  store.waitlists.set(tier.id, new Queue());
  return tier;
}

export function bookTickets(store, details) {
  requireStore(store);
  requireDetails(details, 'Booking details');
  const { eventId, tierId, customerName, quantity } = details;
  requireText(customerName, 'Customer name');
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    throw new DomainError('Quantity must be a whole number from 1 to 10.', 'VALIDATION');
  }

  const tier = requireTier(store, eventId, tierId);
  if (quantity > tier.available) {
    throw new DomainError('There are not enough tickets available.', 'SOLD_OUT');
  }

  const priceCents = tier.priceCents * quantity;
  if (!Number.isSafeInteger(priceCents)) {
    throw new DomainError('Booking price must be a whole number of cents.', 'VALIDATION');
  }

  // Retry if another booking already uses this short reference.
  let reference = newReference();
  while (store.bookingsByReference.has(reference)) {
    reference = newReference();
  }

  const booking = {
    id: newId(),
    reference,
    eventId,
    tierId,
    customerName,
    quantity,
    priceCents,
    status: 'pending',
    createdAt: details.createdAt ?? Date.now(),
  };

  // Change the inventory only after validation and ID generation succeed.
  tier.available -= quantity;
  store.bookings.set(booking.id, booking);
  store.bookingsByReference.set(reference, booking);
  return booking;
}

export function cancelBooking(store, bookingId) {
  requireStore(store);
  const booking = requireRecord(store.bookings, bookingId, 'Booking');
  if (booking.status === 'cancelled') {
    throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
  }

  assertTransition(booking.status, 'cancelled');
  const tier = requireTier(store, booking.eventId, booking.tierId);
  tier.available += booking.quantity;
  // Keep the booking in both indexes so its history is still accessible.
  booking.status = 'cancelled';
  return booking;
}

export function findBookingByReference(store, reference) {
  requireStore(store);
  requireText(reference, 'Booking reference');
  return store.bookingsByReference.get(reference);
}

export function joinWaitlist(store, details) {
  requireStore(store);
  requireDetails(details, 'Waitlist details');
  const { eventId, tierId, customerName, quantity = 1 } = details;
  requireText(customerName, 'Customer name');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    throw new DomainError('Quantity must be a whole number from 1 to 10.', 'VALIDATION');
  }
  requireTier(store, eventId, tierId);

  const entry = { eventId, tierId, customerName, quantity };
  store.waitlists.get(tierId).enqueue(entry);
  return entry;
}

export function processNextWaitlistedCustomer(store, eventId, tierId) {
  requireStore(store);
  const tier = requireTier(store, eventId, tierId);
  const queue = store.waitlists.get(tierId);
  const next = queue.peek();

  if (!next || next.quantity > tier.available) return undefined;

  queue.dequeue();
  return bookTickets(store, next);
}
