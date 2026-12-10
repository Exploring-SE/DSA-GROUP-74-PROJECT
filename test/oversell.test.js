import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

test('SQLite reservation allows only one concurrent booking for the last ticket', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ticketing-oversell-'));
  const repository = createSqliteRepository(join(directory, 'test.sqlite'));

  try {
    const event = await repository.createEvent({
      title: 'Oversell Test Event',
      city: 'Lagos',
      venue: 'Test Hall',
      date: '2026-12-31'
    });
    const tier = await repository.addTier(event.id, {
      name: 'Last Ticket',
      priceCents: 1000,
      capacity: 51
    });
    await repository.publishEvent(event.id);

    for (let index = 0; index < 50; index += 1) {
      await repository.createBooking({
        eventId: event.id,
        tierId: tier.id,
        customerName: `Setup Customer ${index}`,
        quantity: 1
      });
    }

    const results = await Promise.all(Array.from({ length: 50 }, (_, index) =>
      repository.createBooking({
        eventId: event.id,
        tierId: tier.id,
        customerName: `Concurrent Customer ${index}`,
        quantity: 1
      }).then(
        () => ({ success: true }),
        (error) => ({ success: false, error })
      )
    ));

    const successes = results.filter((result) => result.success);
    const failures = results.filter((result) => !result.success);
    const storedTier = await repository.getTier(tier.id);

    assert.equal(successes.length, 1);
    assert.equal(failures.length, 49);
    assert.ok(failures.every(({ error }) => error.code === 'SOLD_OUT'));
    assert.equal(storedTier.available, 0);
    assert.ok(storedTier.capacity - storedTier.available <= storedTier.capacity);
  } finally {
    await repository.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
