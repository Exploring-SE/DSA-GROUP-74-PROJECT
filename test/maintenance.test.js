import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createClock } from '../src/lib/clock.js';
import { createSeatService } from '../src/services/seatService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { runMaintenance } from '../src/jobs/maintenance.js';

test('maintenance cancels an old pending booking once and releases its seat', async () => {
  const repository = createMemoryRepository();
  const event = await repository.createEvent({
    title: 'Maintenance Event',
    city: 'Lagos',
    venue: 'Hall',
    date: '2026-12-31T18:00:00Z',
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 5000,
    capacity: 1,
  });
  await repository.publishEvent(event.id);

  const now = Date.parse('2026-12-20T12:00:00Z');
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-pending',
    customerName: 'Pending',
    quantity: 1,
    createdAt: now - 20 * 60 * 1000,
  });
  const waitlists = createWaitlistService(repository);
  await waitlists.joinWaitlist({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-a',
  });

  const clock = createClock(now);
  const seats = createSeatService(repository, clock, 15 * 60 * 1000);
  const result = await runMaintenance({
    repository,
    seatService: seats,
    clock,
    holdTimeMs: 15 * 60 * 1000,
  });

  assert.deepEqual(result.cancelledBookingIds, [booking.id]);
  assert.equal((await repository.getTier(tier.id)).available, 0);
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'cancelled');
  assert.equal(result.offers.length, 1);
  assert.equal(result.offers[0].userId, 'attendee-a');

  const second = await runMaintenance({
    repository,
    seatService: seats,
    clock,
    holdTimeMs: 15 * 60 * 1000,
  });
  assert.deepEqual(second.cancelledBookingIds, []);
  assert.equal((await repository.getTier(tier.id)).available, 0);
});

test('maintenance leaves paid bookings unchanged', async () => {
  const repository = createMemoryRepository();
  const event = await repository.createEvent({
    title: 'Paid Event',
    city: 'Lagos',
    venue: 'Hall',
    date: '2026-12-31T18:00:00Z',
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 5000,
    capacity: 1,
  });
  await repository.publishEvent(event.id);
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-paid',
    customerName: 'Paid',
    quantity: 1,
    createdAt: Date.parse('2026-12-01T12:00:00Z'),
  });
  await repository.updateBookingStatus(booking.reference, 'paid');

  const now = Date.parse('2026-12-20T12:00:00Z');
  const result = await runMaintenance({
    repository,
    seatService: createSeatService(repository, createClock(now)),
    clock: createClock(now),
    holdTimeMs: 15 * 60 * 1000,
  });

  assert.deepEqual(result.cancelledBookingIds, []);
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'paid');
});
