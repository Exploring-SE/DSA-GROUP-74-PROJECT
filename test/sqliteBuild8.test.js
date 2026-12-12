import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { request } from 'node:http';
import { createApp } from '../src/http/app.js';
import { signToken } from '../src/lib/token.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createSeatService } from '../src/services/seatService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createClock } from '../src/lib/clock.js';
import { runMaintenance } from '../src/jobs/maintenance.js';
import { DomainError } from '../src/domain/errors.js';

process.env.AUTH_TOKEN_SECRET = 'sqlite-build8-test-secret';

function temporaryDatabase() {
  const directory = mkdtempSync(pathJoin(tmpdir(), 'ticketing-build8-'));
  return { directory, path: pathJoin(directory, 'test.sqlite') };
}

async function createFixture({ capacity = 1, priceCents = 5001 } = {}) {
  const temporary = temporaryDatabase();
  const repository = createSqliteRepository(temporary.path);
  const event = await repository.createEvent({
    title: 'SQLite Build 8 Event',
    city: 'Lagos',
    venue: 'Reliability Hall',
    date: '2027-12-31T18:00:00Z',
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents,
    capacity,
  });
  await repository.publishEvent(event.id);
  return { temporary, repository, event, tier };
}

async function closeFixture(fixture, ...repositories) {
  const uniqueRepositories = [...new Set([fixture.repository, ...repositories])];
  await Promise.all(uniqueRepositories.map((repository) => repository.close()));
  rmSync(fixture.temporary.directory, { recursive: true, force: true });
}

async function joinWaitlisted(repository, event, tier, userId) {
  return createWaitlistService(repository).joinWaitlist({
    eventId: event.id,
    tierId: tier.id,
    userId,
    customerName: userId,
    quantity: 1,
  });
}

function requestJson(port, method, path, body, userId) {
  return new Promise((resolve, reject) => {
    const headers = {
      Authorization: `Bearer ${signToken({ userId, role: 'attendee' })}`,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const message = request({ hostname: '127.0.0.1', port, method, path, headers }, (response) => {
      let raw = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { raw += chunk; });
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        body: raw ? JSON.parse(raw) : undefined,
      }));
    });
    message.on('error', reject);
    if (body !== undefined) message.end(JSON.stringify(body));
    else message.end();
  });
}

test('SQLite waitlist joins are unique under simultaneous requests', async () => {
  const fixture = await createFixture();
  const secondRepository = createSqliteRepository(fixture.temporary.path);
  try {
    await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'buyer',
      customerName: 'Buyer',
      quantity: 1,
    });
    const results = await Promise.allSettled([
      joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'same-attendee'),
      joinWaitlisted(secondRepository, fixture.event, fixture.tier, 'same-attendee'),
    ]);

    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.deepEqual(
      results.filter((result) => result.status === 'rejected').map((result) => result.reason.code),
      ['ALREADY_ON_WAITLIST'],
    );
    assert.equal((await fixture.repository.listWaitlistEntries(fixture.tier.id)).length, 1);
  } finally {
    await closeFixture(fixture, secondRepository);
  }
});

test('SQLite-backed API cancellation offers freed seats and accepts the offer', async () => {
  const fixture = await createFixture();
  const app = createApp({ repository: fixture.repository });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  const port = app.address().port;
  try {
    const bookingResponse = await requestJson(port, 'POST', '/api/bookings', {
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      customerName: 'Attendee A',
      quantity: 1,
    }, 'api-attendee-a');
    assert.equal(bookingResponse.statusCode, 201);
    const waitlistResponse = await requestJson(port, 'POST', '/api/waitlist', {
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      customerName: 'Attendee B',
      quantity: 1,
    }, 'api-attendee-b');
    assert.equal(waitlistResponse.statusCode, 201);

    const cancelResponse = await requestJson(
      port,
      'POST',
      `/api/bookings/${bookingResponse.body.reference}/cancel`,
      undefined,
      'api-attendee-a',
    );
    assert.equal(cancelResponse.statusCode, 200);
    const offer = (await fixture.repository.listWaitlistOffers())
      .find((item) => item.status === 'offered');
    assert.equal(offer.userId, 'api-attendee-b');

    const acceptResponse = await requestJson(
      port,
      'POST',
      `/api/waitlist/offers/${offer.id}/accept`,
      undefined,
      'api-attendee-b',
    );
    assert.equal(acceptResponse.statusCode, 200);
    assert.equal(acceptResponse.body.status, 'pending');
    assert.equal((await fixture.repository.listBookingsByUserId('api-attendee-b')).length, 1);
  } finally {
    await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve())));
    await closeFixture(fixture);
  }
});

test('SQLite offers and accepts a waitlist position only once under concurrency', async () => {
  const fixture = await createFixture();
  const secondRepository = createSqliteRepository(fixture.temporary.path);
  const clock = createClock(Date.parse('2027-12-20T12:00:00Z'));
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'buyer',
      customerName: 'Buyer',
      quantity: 1,
    });
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'attendee-a');
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'attendee-b');
    await fixture.repository.cancelAndReleaseBooking(booking.reference);

    const firstSeats = createSeatService(fixture.repository, clock, 15 * 60 * 1000);
    const secondSeats = createSeatService(secondRepository, clock, 15 * 60 * 1000);
    const offers = await Promise.all([
      firstSeats.offerNext(fixture.event.id, fixture.tier.id),
      secondSeats.offerNext(fixture.event.id, fixture.tier.id),
    ]);
    assert.equal(offers.filter(Boolean).length, 1);
    const firstOffer = offers.find(Boolean);
    assert.equal(firstOffer.userId, 'attendee-a');
    assert.deepEqual(
      (await fixture.repository.listWaitlistEntries(fixture.tier.id)).map((entry) => entry.userId),
      ['attendee-b'],
    );

    const accepted = await Promise.allSettled([
      firstSeats.acceptOffer(firstOffer.id, 'attendee-a'),
      secondSeats.acceptOffer(firstOffer.id, 'attendee-a'),
    ]);
    assert.equal(accepted.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(accepted.filter((result) => result.status === 'rejected').length, 1);
    assert.equal((await fixture.repository.listBookingsByUserId('attendee-a')).length, 1);
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 0);
  } finally {
    await closeFixture(fixture, secondRepository);
  }
});

test('SQLite offer expiry releases seats once and passes to the next attendee', async () => {
  const fixture = await createFixture();
  const secondRepository = createSqliteRepository(fixture.temporary.path);
  const clock = createClock(Date.parse('2027-12-20T12:00:00Z'));
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'buyer',
      customerName: 'Buyer',
      quantity: 1,
    });
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'attendee-a');
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'attendee-b');
    await fixture.repository.cancelAndReleaseBooking(booking.reference);
    const firstSeats = createSeatService(fixture.repository, clock, 15 * 60 * 1000);
    const secondSeats = createSeatService(secondRepository, clock, 15 * 60 * 1000);
    const offer = await firstSeats.offerNext(fixture.event.id, fixture.tier.id);

    clock.advanceBy(15 * 60 * 1000);
    await Promise.all([firstSeats.expireOffers(), secondSeats.expireOffers()]);

    const activeOffers = (await fixture.repository.listWaitlistOffers())
      .filter((item) => item.status === 'offered');
    assert.equal(activeOffers.length, 1);
    assert.equal(activeOffers[0].userId, 'attendee-b');
    assert.equal((await fixture.repository.getWaitlistOffer(offer.id)).status, 'expired');
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 0);
    await assert.rejects(
      () => firstSeats.acceptOffer(offer.id, 'attendee-a'),
      (error) => error instanceof DomainError && error.code === 'OFFER_EXPIRED',
    );
  } finally {
    await closeFixture(fixture, secondRepository);
  }
});

test('SQLite expired acceptance immediately offers the released seats to the next attendee', async () => {
  const fixture = await createFixture();
  const clock = createClock(Date.parse('2027-12-20T12:00:00Z'));
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'buyer',
      customerName: 'Buyer',
      quantity: 1,
    });
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'attendee-a');
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'attendee-b');
    await fixture.repository.cancelAndReleaseBooking(booking.reference);

    const seats = createSeatService(fixture.repository, clock, 15 * 60 * 1000);
    const firstOffer = await seats.offerNext(fixture.event.id, fixture.tier.id);
    clock.advanceBy(15 * 60 * 1000);

    await assert.rejects(
      () => seats.acceptOffer(firstOffer.id, 'attendee-a'),
      (error) => error instanceof DomainError && error.code === 'OFFER_EXPIRED',
    );

    const activeOffers = (await fixture.repository.listWaitlistOffers())
      .filter((offer) => offer.status === 'offered');
    assert.equal(activeOffers.length, 1);
    assert.equal(activeOffers[0].userId, 'attendee-b');
    assert.equal((await fixture.repository.getWaitlistOffer(firstOffer.id)).status, 'expired');
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 0);
  } finally {
    await closeFixture(fixture);
  }
});

test('SQLite paid cancellation recovers from a failed refund and releases seats once', async () => {
  const fixture = await createFixture({ priceCents: 5001 });
  const now = Date.parse('2027-12-20T12:00:00Z');
  const clock = createClock(now);
  let attempts = 0;
  const gateway = {
    async processPayment() { return { status: 'success' }; },
    async refundPayment() {
      attempts += 1;
      return attempts === 1
        ? { status: 'declined', code: 'REFUND_FAILED' }
        : { status: 'success' };
    },
  };
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'attendee',
      customerName: 'Attendee',
      quantity: 1,
    });
    await fixture.repository.updateBookingStatus(booking.reference, 'paid');
    const service = createBookingService(fixture.repository, gateway, clock);

    await assert.rejects(
      () => service.cancelBooking(booking.reference, 'attendee'),
      (error) => error.code === 'REFUND_FAILED',
    );
    assert.equal((await fixture.repository.getBookingByReference(booking.reference)).status, 'paid');
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 0);

    const cancelled = await service.cancelBooking(booking.reference, 'attendee');
    assert.equal(cancelled.status, 'cancelled');
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 1);
    await assert.rejects(
      () => service.cancelBooking(booking.reference, 'attendee'),
      (error) => error.code === 'ALREADY_CANCELLED',
    );
    assert.equal(attempts, 2);
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 1);
  } finally {
    await closeFixture(fixture);
  }
});

test('SQLite simultaneous paid cancellations produce one refund and one seat release', async () => {
  const fixture = await createFixture();
  const secondRepository = createSqliteRepository(fixture.temporary.path);
  const clock = createClock(Date.parse('2027-12-20T12:00:00Z'));
  let refundCalls = 0;
  const gateway = {
    async refundPayment() {
      refundCalls += 1;
      return { status: 'success' };
    },
  };
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'attendee',
      customerName: 'Attendee',
      quantity: 1,
    });
    await fixture.repository.updateBookingStatus(booking.reference, 'paid');
    const services = [
      createBookingService(fixture.repository, gateway, clock),
      createBookingService(secondRepository, gateway, clock),
    ];
    const results = await Promise.allSettled(
      services.map((service) => service.cancelBooking(booking.reference, 'attendee')),
    );
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(refundCalls, 1);
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 1);
    assert.equal((await fixture.repository.getBookingByReference(booking.reference)).status, 'cancelled');
  } finally {
    await closeFixture(fixture, secondRepository);
  }
});

test('SQLite maintenance expires pending holds, offers waitlist seats, and is repeatable', async () => {
  const fixture = await createFixture();
  const clock = createClock(Date.parse('2027-12-20T12:00:00Z'));
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'pending-attendee',
      customerName: 'Pending',
      quantity: 1,
      createdAt: clock.now() - 20 * 60 * 1000,
    });
    await joinWaitlisted(fixture.repository, fixture.event, fixture.tier, 'waitlisted-attendee');
    const seats = createSeatService(fixture.repository, clock, 15 * 60 * 1000);

    const first = await runMaintenance({
      repository: fixture.repository,
      seatService: seats,
      clock,
      holdTimeMs: 15 * 60 * 1000,
    });
    assert.deepEqual(first.cancelledBookingIds, [booking.id]);
    assert.equal(first.offers.length, 1);
    assert.equal(first.offers[0].userId, 'waitlisted-attendee');
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 0);

    const second = await runMaintenance({
      repository: fixture.repository,
      seatService: seats,
      clock,
      holdTimeMs: 15 * 60 * 1000,
    });
    assert.deepEqual(second.cancelledBookingIds, []);
    assert.equal((await fixture.repository.getTier(fixture.tier.id)).available, 0);
    assert.equal((await fixture.repository.listWaitlistOffers()).filter((offer) => offer.status === 'offered').length, 1);
  } finally {
    await closeFixture(fixture);
  }
});

test('SQLite expired pending bookings reject payment with BOOKING_EXPIRED', async () => {
  const fixture = await createFixture();
  const clock = createClock(Date.parse('2027-12-20T12:00:00Z'));
  try {
    const booking = await fixture.repository.createBooking({
      eventId: fixture.event.id,
      tierId: fixture.tier.id,
      userId: 'expired-attendee',
      customerName: 'Expired',
      quantity: 1,
      createdAt: clock.now() - 20 * 60 * 1000,
    });
    await runMaintenance({
      repository: fixture.repository,
      seatService: createSeatService(fixture.repository, clock),
      clock,
      holdTimeMs: 15 * 60 * 1000,
    });
    const service = createBookingService(fixture.repository, {
      async processPayment() { return { status: 'success' }; },
    }, clock);
    await assert.rejects(
      () => service.payBooking(booking.reference, 'expired-attendee', { token: 'tok_success' }),
      (error) => error instanceof DomainError && error.code === 'BOOKING_EXPIRED',
    );
  } finally {
    await closeFixture(fixture);
  }
});
