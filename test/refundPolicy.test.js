import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateRefund } from '../src/domain/refundPolicy.js';
import { DomainError } from '../src/domain/errors.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-01T12:00:00Z');

function calculateForDays(amountCents, daysBeforeStart) {
  return calculateRefund({
    amountCents,
    startsAt: new Date(NOW + daysBeforeStart * DAY).toISOString(),
    now: new Date(NOW).toISOString(),
  });
}

test('exactly 7 days refunds 100%', () => {
  assert.equal(calculateForDays(5001, 7), 5001);
});

test('more than 7 days refunds 100%', () => {
  assert.equal(calculateForDays(5001, 8), 5001);
});

test('6 days 23 hours refunds 50%', () => {
  const startsAt = new Date(NOW + 6 * DAY + 23 * 60 * 60 * 1000);

  assert.equal(calculateRefund({
    amountCents: 5001,
    startsAt: startsAt.toISOString(),
    now: new Date(NOW).toISOString(),
  }), 2500);
});

test('exactly 2 days refunds 50%', () => {
  assert.equal(calculateForDays(5001, 2), 2500);
});

test('1 day 23 hours refunds 0%', () => {
  const startsAt = new Date(NOW + 1 * DAY + 23 * 60 * 60 * 1000);

  assert.equal(calculateRefund({
    amountCents: 5001,
    startsAt: startsAt.toISOString(),
    now: new Date(NOW).toISOString(),
  }), 0);
});

test('less than 2 days refunds 0%', () => {
  assert.equal(calculateForDays(5001, 1), 0);
});

test('event at or after the start throws EVENT_STARTED', () => {
  for (const startsAt of [NOW, NOW - DAY]) {
    assert.throws(
      () => calculateRefund({
        amountCents: 5000,
        startsAt: new Date(startsAt).toISOString(),
        now: new Date(NOW).toISOString(),
      }),
      (error) => error instanceof DomainError && error.code === 'EVENT_STARTED',
    );
  }
});

test('invalid amounts and dates are rejected', () => {
  assert.throws(
    () => calculateRefund({
      amountCents: 10.5,
      startsAt: '2026-12-10T12:00:00Z',
      now: '2026-12-01T12:00:00Z',
    }),
    (error) => error instanceof DomainError && error.code === 'VALIDATION',
  );
  assert.throws(
    () => calculateRefund({
      amountCents: 1000,
      startsAt: 'not-a-date',
      now: '2026-12-01T12:00:00Z',
    }),
    (error) => error instanceof DomainError && error.code === 'VALIDATION',
  );
});