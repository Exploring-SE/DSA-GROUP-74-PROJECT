import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createSeatService } from '../src/services/seatService.js';
import { createClock } from '../src/lib/clock.js';
import { DomainError } from '../src/domain/errors.js';

async function createSoldOutTier() {
  const repository = createMemoryRepository();
  const event = await repository.createEvent({
    title: 'Waitlist Concert',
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
  await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'buyer',
    customerName: 'Buyer',
    quantity: 1,
  });
  return { repository, event, tier };
}

test('waitlist rejects tiers with seats and repeated joins', async () => {
  const repository = createMemoryRepository();
  const event = await repository.createEvent({
    title: 'Open Event',
    city: 'Lagos',
    venue: 'Hall',
    date: '2026-12-31T18:00:00Z',
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 5000,
    capacity: 2,
  });
  const waitlists = createWaitlistService(repository);

  await assert.rejects(
    () => waitlists.joinWaitlist({
      eventId: event.id,
      tierId: tier.id,
      userId: 'attendee-a',
    }),
    (error) => error instanceof DomainError && error.code === 'NOT_SOLD_OUT',
  );

  const soldOut = await createSoldOutTier();
  const soldOutWaitlists = createWaitlistService(soldOut.repository);
  await soldOutWaitlists.joinWaitlist({
    eventId: soldOut.event.id,
    tierId: soldOut.tier.id,
    userId: 'attendee-a',
  });
  await assert.rejects(
    () => soldOutWaitlists.joinWaitlist({
      eventId: soldOut.event.id,
      tierId: soldOut.tier.id,
      userId: 'attendee-a',
    }),
    (error) => error instanceof DomainError && error.code === 'ALREADY_ON_WAITLIST',
  );
});

test('freed seat is offered in waitlist order and expires to the next person', async () => {
  const { repository, event, tier } = await createSoldOutTier();
  const now = Date.parse('2026-12-20T12:00:00Z');
  const clock = createClock(now);
  const waitlists = createWaitlistService(repository, clock);
  const seats = createSeatService(repository, clock, 15 * 60 * 1000);

  await waitlists.joinWaitlist({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-a',
  });
  await waitlists.joinWaitlist({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-b',
  });
  await waitlists.joinWaitlist({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-c',
  });

  await repository.releaseOfferedSeats(tier.id, 1);
  const firstOffer = await seats.offerNext(event.id, tier.id);
  assert.equal(firstOffer.userId, 'attendee-a');
  assert.equal((await repository.getTier(tier.id)).available, 0);

  clock.advanceBy(15 * 60 * 1000);
  await seats.expireOffers();
  const secondOffer = (await repository.listWaitlistOffers())
    .find((offer) => offer.status === 'offered' && offer.userId === 'attendee-b');
  assert.equal(secondOffer.userId, 'attendee-b');

  await assert.rejects(
    () => seats.acceptOffer(firstOffer.id, 'attendee-a'),
    (error) => error instanceof DomainError && error.code === 'OFFER_EXPIRED',
  );

  const accepted = await seats.acceptOffer(secondOffer.id, 'attendee-b');
  assert.equal(accepted.status, 'pending');
  assert.equal(accepted.userId, 'attendee-b');
  assert.equal((await repository.getTier(tier.id)).available, 0);

  const remainingEntries = await repository.listWaitlistEntries(tier.id);
  assert.deepEqual(remainingEntries.map((entry) => entry.userId), ['attendee-c']);
});
