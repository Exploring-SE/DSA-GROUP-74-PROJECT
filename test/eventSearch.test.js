import assert from 'node:assert/strict';
import test from 'node:test';
import { DomainError } from '../src/domain/errors.js';
import { filterEvents, searchEvents, sortEvents } from '../src/domain/eventSearch.js';
import { mergeSort } from '../src/domain/sorting.js';

function createSummary(id, title, city, venue, date, tiers = []) {
  return { id, title, city, venue, date, tiers };
}

function createEvents() {
  return [
    createSummary('tech', 'Lagos Tech Meetup', 'Lagos', 'Civic Center', '2026-12-05T17:00:00Z', [
      { priceCents: 5000, available: 2 },
    ]),
    createSummary('jazz', 'Abuja Jazz Night', 'Abuja', 'Jazz Hall', '2026-12-06', [
      { priceCents: 3000, available: 0 },
    ]),
    createSummary('free', 'Lagos Art Show', 'Lagos', 'Art Hall', '2026-12-04'),
    createSummary('cheap', 'Lagos Design Night', 'Lagos', 'Design Hall', '2026-12-05', [
      { priceCents: 2000, available: 4 },
    ]),
  ];
}

function assertErrorCode(action, code) {
  assert.throws(action, (error) => error instanceof DomainError && error.code === code);
}

test('S05: text search ignores case and matches title or venue', () => {
  const events = createEvents();

  assert.deepEqual(filterEvents(events, { q: 'JAZZ' }).map((event) => event.id), ['jazz']);
  assert.deepEqual(filterEvents(events, { q: 'DESIGN HALL' }).map((event) => event.id), [
    'cheap',
  ]);
});

test('S05: city matching is exact and ignores case', () => {
  const events = createEvents();

  assert.deepEqual(filterEvents(events, { city: 'lagos' }).map((event) => event.id), [
    'tech',
    'free',
    'cheap',
  ]);
  assert.deepEqual(filterEvents(events, { city: 'Lagos State' }), []);
});

test('S05: maximum price uses the cheapest tier and excludes tierless events', () => {
  const events = createEvents();
  const result = searchEvents(events, { maxPriceCents: 4000 }, 'price');

  assert.deepEqual(result.map((event) => event.id), ['cheap', 'jazz']);
});

test('S05: price sorting puts events without tiers last', () => {
  const events = createEvents();

  assert.deepEqual(sortEvents(events, 'price').map((event) => event.id), [
    'cheap',
    'jazz',
    'tech',
    'free',
  ]);
});

test('S05: date sorting is earliest first and breaks ties by title then id', () => {
  const events = [
    createSummary('z', 'Zulu', 'Lagos', 'Hall', '2026-12-05'),
    createSummary('b', 'Alpha', 'Lagos', 'Hall', '2026-12-05'),
    createSummary('a', 'Alpha', 'Lagos', 'Hall', '2026-12-05'),
    createSummary('early', 'Earlier', 'Lagos', 'Hall', '2026-12-04'),
  ];

  assert.deepEqual(sortEvents(events, 'date').map((event) => event.id), [
    'early',
    'a',
    'b',
    'z',
  ]);
});

test('S05: a date-only end date includes events later that day', () => {
  const events = [
    createSummary('evening', 'Evening Event', 'Lagos', 'Hall', '2026-12-05T17:00:00Z'),
  ];

  assert.deepEqual(filterEvents(events, { to: '2026-12-05' }), events);
});

test('S05: availability filtering excludes sold-out events and sorting puts most seats first', () => {
  const events = createEvents();

  assert.deepEqual(filterEvents(events, { onlyAvailable: true }).map((event) => event.id), [
    'tech',
    'cheap',
  ]);
  assert.deepEqual(sortEvents(events, 'availability').map((event) => event.id), [
    'cheap',
    'tech',
    'jazz',
    'free',
  ]);
});

test('S05: invalid dates, fractional prices, and unknown sorts return VALIDATION', () => {
  const events = createEvents();

  assertErrorCode(() => filterEvents(events, { from: 'not-a-date' }), 'VALIDATION');
  assertErrorCode(() => filterEvents(events, { to: '2026-02-31' }), 'VALIDATION');
  assertErrorCode(() => filterEvents(events, { maxPriceCents: 12.5 }), 'VALIDATION');
  assertErrorCode(() => sortEvents(events, 'unknown'), 'VALIDATION');
});

test('S05: filtering and sorting return new lists without changing inputs', () => {
  const events = createEvents();
  const original = structuredClone(events);
  const filtered = filterEvents(events, { city: 'Lagos' });
  const sorted = sortEvents(events, 'date');
  const searched = searchEvents(events, { q: 'Lagos' }, 'price');

  assert.notEqual(filtered, events);
  assert.notEqual(sorted, events);
  assert.notEqual(searched, events);
  assert.deepEqual(events, original);
});

test('mergeSort is stable, returns a new list, and leaves its input unchanged', () => {
  const items = [
    { key: 1, name: 'first' },
    { key: 1, name: 'second' },
    { key: 0, name: 'third' },
  ];
  const original = structuredClone(items);
  const result = mergeSort(items, (first, second) => first.key - second.key);

  assert.deepEqual(result.map((item) => item.name), ['third', 'first', 'second']);
  assert.notEqual(result, items);
  assert.deepEqual(items, original);
});

test('filtering and sorting empty lists returns empty lists', () => {
  assert.deepEqual(filterEvents([], {}), []);
  assert.deepEqual(sortEvents([], 'date'), []);
  assert.deepEqual(searchEvents([], {}, 'price'), []);
  assert.deepEqual(mergeSort([], () => 0), []);
});
