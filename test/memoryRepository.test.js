import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { DomainError } from '../src/domain/errors.js';

const eventDetails = {
  title: 'Lagos Tech Meetup',
  city: 'Lagos',
  venue: 'Civic Center',
  date: '2026-12-05',
};

async function createRepositoryEvent(repository) {
  const event = await repository.createEvent(eventDetails);
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 5000,
    capacity: 5,
  });
  return { event, tier };
}

function assertDomainError(action, code) {
  return assert.rejects(
    action,
    (error) => error instanceof DomainError && error.code === code,
  );
}

test('creates and retrieves an event', async () => {
  const repository = createMemoryRepository();
  const event = await repository.createEvent(eventDetails);

  assert.deepEqual(await repository.getEvent(event.id), event);
});

test('creates and retrieves a tier', async () => {
  const repository = createMemoryRepository();
  const { tier } = await createRepositoryEvent(repository);

  assert.deepEqual(await repository.getTier(tier.id), tier);
});

test('publishes and unpublishes an event through the repository', async () => {
  const repository = createMemoryRepository();
  const { event } = await createRepositoryEvent(repository);

  await repository.publishEvent(event.id);
  assert.equal((await repository.getEvent(event.id)).published, true);
  await repository.unpublishEvent(event.id);
  assert.equal((await repository.getEvent(event.id)).published, false);
});

test('creates and retrieves a booking by reference', async () => {
  const repository = createMemoryRepository();
  const { event, tier } = await createRepositoryEvent(repository);
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    customerName: 'Customer',
    quantity: 2,
  });

  assert.deepEqual(await repository.getBookingByReference(booking.reference), booking);
});

test('separate repository instances do not share data', async () => {
  const first = createMemoryRepository();
  const second = createMemoryRepository();
  const event = await first.createEvent(eventDetails);

  assert.equal(await second.getEvent(event.id), undefined);
});

test('repository methods return promises', () => {
  const repository = createMemoryRepository();
  const result = repository.createEvent(eventDetails);

  assert.equal(result instanceof Promise, true);
  return result;
});

test('invalid domain operations preserve existing domain errors', async () => {
  const repository = createMemoryRepository();

  await assertDomainError(
    () => repository.createEvent({ ...eventDetails, date: 'not-a-date' }),
    'VALIDATION',
  );
  await assertDomainError(
    () => repository.addTier('missing-event', { name: 'General', priceCents: 5000, capacity: 5 }),
    'NOT_FOUND',
  );
});

test('booking status updates enforce state transitions', async () => {
  const repository = createMemoryRepository();
  const { event, tier } = await createRepositoryEvent(repository);
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    customerName: 'Customer',
    quantity: 1,
  });

  const paidBooking = await repository.updateBookingStatus(booking.reference, 'paid');
  assert.equal(paidBooking.status, 'paid');
  await assertDomainError(
    () => repository.updateBookingStatus(booking.reference, 'pending'),
    'INVALID_TRANSITION',
  );
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'paid');
});

test('missing booking status updates return NOT_FOUND', async () => {
  const repository = createMemoryRepository();

  await assertDomainError(
    () => repository.updateBookingStatus('missing-reference', 'paid'),
    'NOT_FOUND',
  );
});
