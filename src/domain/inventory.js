import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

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
  requireDetails(details, 'Event details');
  const { title, city, venue, date } = details;
  requireText(title, 'Title');
  requireText(city, 'City');
  requireText(venue, 'Venue');
  requireText(date, 'Date');
  if (Number.isNaN(Date.parse(date))) {
    throw new DomainError('Date must be a valid date string.', 'VALIDATION');
  }

  const event = { id: newId(), title, city, venue, date };
  store.events.set(event.id, event);
  return event;
}

export function addTier(store, eventId, details) {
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
  requireDetails(details, 'Booking details');
  const { eventId, tierId, customerName, quantity } = details;
  requireText(customerName, 'Customer name');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    throw new DomainError('Quantity must be a whole number from 1 to 10.', 'VALIDATION');
  }

  const tier = requireTier(store, eventId, tierId);
  if (quantity > tier.available) {
    throw new DomainError('There are not enough tickets available.', 'SOLD_OUT');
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
    status: 'booked',
  };

  // Change the inventory only after validation and ID generation succeed.
  tier.available -= quantity;
  store.bookings.set(booking.id, booking);
  store.bookingsByReference.set(reference, booking);
  return booking;
}

export function cancelBooking(store, bookingId) {
  const booking = requireRecord(store.bookings, bookingId, 'Booking');
  if (booking.status === 'cancelled') {
    throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
  }

  const tier = requireTier(store, booking.eventId, booking.tierId);
  tier.available += booking.quantity;
  // Keep the booking in both indexes so its history is still accessible.
  booking.status = 'cancelled';
  return booking;
}

export function findBookingByReference(store, reference) {
  requireText(reference, 'Booking reference');
  return store.bookingsByReference.get(reference);
}

export function joinWaitlist(store, details) {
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
  const tier = requireTier(store, eventId, tierId);
  const queue = store.waitlists.get(tierId);
  const next = queue.peek();

  if (!next || next.quantity > tier.available) return undefined;

  queue.dequeue();
  return bookTickets(store, next);
}
