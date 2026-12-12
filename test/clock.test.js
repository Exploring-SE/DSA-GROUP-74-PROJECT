import assert from 'node:assert/strict';
import test from 'node:test';
import { clock, createClock } from '../src/lib/clock.js';

test('createClock starts at the supplied millisecond time', () => {
  const controllableClock = createClock(1_700_000_000_000);

  assert.equal(controllableClock.now(), 1_700_000_000_000);
});

test('setNow and advanceBy change the clock time', () => {
  const controllableClock = createClock(new Date('2026-01-01T00:00:00Z'));

  controllableClock.setNow('2026-01-02T00:00:00Z');
  assert.equal(controllableClock.now(), Date.parse('2026-01-02T00:00:00Z'));

  controllableClock.advanceBy(60_000);
  assert.equal(controllableClock.now(), Date.parse('2026-01-02T00:01:00Z'));
});

test('createClock can use a custom now provider', () => {
  let current = 100;
  const controllableClock = createClock(() => current);

  assert.equal(controllableClock.now(), 100);
  current = 200;
  assert.equal(controllableClock.now(), 200);
});

test('the default clock provides real time', () => {
  const before = Date.now();
  const after = clock.now();

  assert.equal(Number.isFinite(after), true);
  assert.ok(after >= before);
});
