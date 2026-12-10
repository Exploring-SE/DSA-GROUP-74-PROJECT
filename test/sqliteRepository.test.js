import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

function temporaryDatabasePath() {
  const directory = mkdtempSync(join(tmpdir(), 'ticketing-sqlite-'));
  return {
    directory,
    path: join(directory, 'test.sqlite')
  };
}

test('SQLite repository persists data and preserves repository shapes', async () => {
  const temporary = temporaryDatabasePath();
  const firstRepository = createSqliteRepository(temporary.path);

  const event = await firstRepository.createEvent({
    title: 'Persistent Event',
    city: 'Lagos',
    venue: 'Persistent Hall',
    date: '2026-12-31'
  });
  const tier = await firstRepository.addTier(event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 10
  });
  await firstRepository.publishEvent(event.id);
  const booking = await firstRepository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    customerName: 'Ada',
    quantity: 2
  });
  await firstRepository.close();

  const secondRepository = createSqliteRepository(temporary.path);
  assert.deepEqual(await secondRepository.getEvent(event.id), {
    ...event,
    published: true
  });
  assert.deepEqual(await secondRepository.getTier(tier.id), {
    ...tier,
    available: 8
  });
  assert.deepEqual(
    await secondRepository.getBookingByReference(booking.reference),
    booking
  );
  await secondRepository.close();
  rmSync(temporary.directory, { recursive: true, force: true });
});

test('SQLite repository keeps invalid domain operations as domain errors', async () => {
  const temporary = temporaryDatabasePath();
  const repository = createSqliteRepository(temporary.path);

  await assert.rejects(
    repository.createEvent({ title: '', city: 'Lagos', venue: 'Hall', date: '2026-12-31' }),
    (error) => error.code === 'VALIDATION'
  );
  await repository.close();
  rmSync(temporary.directory, { recursive: true, force: true });
});

test('SQLite persists event and booking ownership across a service restart', async () => {
  const temporary = temporaryDatabasePath();
  let repository = createSqliteRepository(temporary.path);

  const event = await repository.createEvent({
    title: 'Owned Event',
    city: 'Lagos',
    venue: 'Ownership Hall',
    date: '2026-12-31'
  }, 'organizer-1');
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 10
  });
  await repository.publishEvent(event.id);
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-1',
    customerName: 'Ada',
    quantity: 1
  });

  assert.equal((await repository.getEvent(event.id)).organizerId, 'organizer-1');
  assert.equal((await repository.getBookingByReference(booking.reference)).userId, 'attendee-1');
  await repository.close();

  repository = createSqliteRepository(temporary.path);
  const bookingService = createBookingService(repository, createMockPaymentGateway());
  const paidBooking = await bookingService.payBooking(
    booking.reference,
    'attendee-1',
    { token: 'tok_success' },
  );
  assert.equal(paidBooking.status, 'paid');
  await assert.rejects(
    () => bookingService.payBooking(booking.reference, 'other-user', { token: 'tok_success' }),
    (error) => error.code === 'FORBIDDEN'
  );

  const pendingBooking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-2',
    customerName: 'Bola',
    quantity: 1
  });
  await assert.rejects(
    () => bookingService.cancelBooking(pendingBooking.reference, 'other-user'),
    (error) => error.code === 'FORBIDDEN'
  );
  const cancelledBooking = await bookingService.cancelBooking(
    pendingBooking.reference,
    'attendee-2',
  );
  assert.equal(cancelledBooking.status, 'cancelled');

  await assert.rejects(
    () => repository.createEvent({
      title: 'Invalid Organizer Event',
      city: 'Lagos',
      venue: 'Ownership Hall',
      date: '2026-12-31'
    }, 'attendee-1'),
    (error) => error.code === 'FORBIDDEN'
  );

  await repository.close();
  rmSync(temporary.directory, { recursive: true, force: true });
});

test('SQLite connection adds ownership columns to a legacy database', async () => {
  const temporary = temporaryDatabasePath();
  const legacyDatabase = new DatabaseSync(temporary.path);
  legacyDatabase.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, role TEXT NOT NULL);
    CREATE TABLE events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      city TEXT NOT NULL,
      venue TEXT NOT NULL,
      date TEXT NOT NULL,
      published INTEGER NOT NULL
    );
    CREATE TABLE ticket_tiers (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      capacity INTEGER NOT NULL,
      sold INTEGER NOT NULL
    );
    CREATE TABLE bookings (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL UNIQUE,
      event_id TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      price_cents INTEGER NOT NULL,
      status TEXT NOT NULL
    );
  `);
  legacyDatabase.close();

  const repository = createSqliteRepository(temporary.path);
  const database = new DatabaseSync(temporary.path);
  const eventColumns = database.prepare('PRAGMA table_info(events)').all();
  const bookingColumns = database.prepare('PRAGMA table_info(bookings)').all();

  assert.ok(eventColumns.some((column) => column.name === 'organizer_id'));
  assert.ok(bookingColumns.some((column) => column.name === 'user_id'));
  database.close();
  await repository.close();
  rmSync(temporary.directory, { recursive: true, force: true });
});

test('SQLite isolates bookings by attendee', async () => {
  const temporary = temporaryDatabasePath();
  const repository = createSqliteRepository(temporary.path);

  const event = await repository.createEvent({
    title: 'Attendee Isolation Event',
    city: 'Lagos',
    venue: 'Isolation Hall',
    date: '2026-12-31'
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 10
  });
  await repository.publishEvent(event.id);

  const firstBooking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-one',
    customerName: 'Attendee One',
    quantity: 1
  });
  const secondBooking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-two',
    customerName: 'Attendee Two',
    quantity: 1
  });

  const firstBookings = await repository.listBookingsByUserId('attendee-one');
  const secondBookings = await repository.listBookingsByUserId('attendee-two');

  assert.deepEqual(firstBookings.map((booking) => booking.reference), [firstBooking.reference]);
  assert.deepEqual(secondBookings.map((booking) => booking.reference), [secondBooking.reference]);
  assert.equal(firstBookings.some((booking) => booking.reference === secondBooking.reference), false);
  assert.equal(secondBookings.some((booking) => booking.reference === firstBooking.reference), false);

  await repository.close();
  rmSync(temporary.directory, { recursive: true, force: true });
});

test('SQLite cancellation restores ticket availability', async () => {
  const temporary = temporaryDatabasePath();
  const repository = createSqliteRepository(temporary.path);

  const event = await repository.createEvent({
    title: 'Cancellation Event',
    city: 'Lagos',
    venue: 'Cancellation Hall',
    date: '2026-12-31'
  });
  const tier = await repository.addTier(event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 10
  });
  const booking = await repository.createBooking({
    eventId: event.id,
    tierId: tier.id,
    userId: 'attendee-cancel',
    customerName: 'Attendee Cancel',
    quantity: 3
  });

  assert.equal((await repository.getTier(tier.id)).available, 7);
  const cancelledBooking = await repository.cancelBooking(booking.id);

  assert.equal(cancelledBooking.status, 'cancelled');
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'cancelled');
  assert.equal((await repository.getTier(tier.id)).available, 10);

  await repository.close();
  rmSync(temporary.directory, { recursive: true, force: true });
});
