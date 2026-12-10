import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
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
