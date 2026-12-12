import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createClock } from '../src/lib/clock.js';
import { DomainError } from '../src/domain/errors.js';

async function createPaidBooking() {
  const repository = createMemoryRepository();
  const event = await repository.createEvent({
    title: 'Refund Event',
    city: 'Lagos',
    venue: 'Hall',
    date: '2026-12-31T18:00:00Z',
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 5001,
    capacity: 2,
  });
  await repository.publishEvent(event.id);
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-1',
    customerName: 'Attendee',
    quantity: 1,
  });
  const clock = createClock(Date.parse('2026-12-20T12:00:00Z'));
  const gateway = createMockPaymentGateway();
  const refunds = [];
  gateway.refundPayment = async ({ amountCents }) => {
    refunds.push(amountCents);
    return { status: 'success' };
  };
  const service = createBookingService(repository, gateway, clock);
  await service.payBooking(
    booking.reference,
    'attendee-1',
    { token: 'tok_success' },
  );
  return { repository, tier, booking, gateway, refunds, service };
}

test('cancelling a paid booking releases seats once and refund is called once', async () => {
  const { repository, tier, booking, refunds, service } = await createPaidBooking();

  const first = await service.cancelBooking(booking.reference, 'attendee-1');
  assert.equal(first.status, 'cancelled');
  assert.equal((await repository.getTier(tier.id)).available, 2);
  assert.deepEqual(refunds, [5001]);

  await assert.rejects(
    () => service.cancelBooking(booking.reference, 'attendee-1'),
    (error) => error instanceof DomainError && error.code === 'ALREADY_CANCELLED',
  );
  assert.equal((await repository.getTier(tier.id)).available, 2);
  assert.deepEqual(refunds, [5001]);
});
