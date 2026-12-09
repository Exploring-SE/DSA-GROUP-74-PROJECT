import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function parseDate(value, label) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) {
    throw new DomainError(label + ' must be a valid ISO date.', 'VALIDATION');
  }

  const timestamp = Date.parse(value);
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const calendarDate = new Date(value.slice(0, 10) + 'T00:00:00.000Z');
  const hasValidDay =
    calendarDate.getUTCFullYear() === year &&
    calendarDate.getUTCMonth() === month - 1 &&
    calendarDate.getUTCDate() === day;

  if (!Number.isFinite(timestamp) || !hasValidDay) {
    throw new DomainError(label + ' must be a valid ISO date.', 'VALIDATION');
  }

  return timestamp;
}

function compareTitleAndId(first, second) {
  const titleOrder = first.title.localeCompare(second.title);
  return titleOrder || first.id.localeCompare(second.id);
}

function getCheapestPrice(event) {
  if (!event.tiers || event.tiers.length === 0) return null;

  let cheapest = event.tiers[0].priceCents;
  for (const tier of event.tiers) {
    if (tier.priceCents < cheapest) cheapest = tier.priceCents;
  }
  return cheapest;
}

function getAvailableSeats(event) {
  let available = 0;
  for (const tier of event.tiers || []) {
    available += tier.available;
  }
  return available;
}

function validateCriteria(criteria) {
  if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)) {
    throw new DomainError('Search criteria must be an object.', 'VALIDATION');
  }

  for (const key of ['q', 'city']) {
    if (criteria[key] !== undefined && typeof criteria[key] !== 'string') {
      throw new DomainError(key + ' must be text.', 'VALIDATION');
    }
  }

  if (criteria.from !== undefined) parseDate(criteria.from, 'Start date');
  if (criteria.to !== undefined) parseDate(criteria.to, 'End date');
  if (
    criteria.maxPriceCents !== undefined &&
    (!Number.isSafeInteger(criteria.maxPriceCents) || criteria.maxPriceCents < 0)
  ) {
    throw new DomainError('Maximum price must be a nonnegative whole number of cents.', 'VALIDATION');
  }
}

export function filterEvents(summaries, criteria = {}) {
  if (!Array.isArray(summaries)) {
    throw new DomainError('Event summaries must be a list.', 'VALIDATION');
  }
  validateCriteria(criteria);

  const query = criteria.q ? criteria.q.trim().toLowerCase() : '';
  const city = criteria.city ? criteria.city.toLowerCase() : '';
  const fromTime = criteria.from === undefined ? null : parseDate(criteria.from, 'Start date');
  let toTime = criteria.to === undefined ? null : parseDate(criteria.to, 'End date');

  if (toTime !== null && DATE_ONLY_PATTERN.test(criteria.to)) {
    toTime += MILLISECONDS_PER_DAY - 1;
  }

  return summaries.filter((event) => {
    if (query) {
      if (
        !event.title.toLowerCase().includes(query) &&
        !event.venue.toLowerCase().includes(query)
      ) {
        return false;
      }
    }

    if (city && event.city.toLowerCase() !== city) return false;

    if (fromTime !== null || toTime !== null) {
      const eventTime = parseDate(event.date, 'Event date');
      if (fromTime !== null && eventTime < fromTime) return false;
      if (toTime !== null && eventTime > toTime) return false;
    }

    if (criteria.maxPriceCents !== undefined) {
      const cheapestPrice = getCheapestPrice(event);
      if (cheapestPrice === null || cheapestPrice > criteria.maxPriceCents) return false;
    }

    if (criteria.onlyAvailable && getAvailableSeats(event) <= 0) return false;
    return true;
  });
}

export function sortEvents(summaries, sortBy) {
  if (!Array.isArray(summaries)) {
    throw new DomainError('Event summaries must be a list.', 'VALIDATION');
  }

  let compareEvents;
  if (sortBy === 'date') {
    compareEvents = (first, second) => {
      const dateOrder = parseDate(first.date, 'Event date') - parseDate(second.date, 'Event date');
      return dateOrder || compareTitleAndId(first, second);
    };
  } else if (sortBy === 'price') {
    compareEvents = (first, second) => {
      const firstPrice = getCheapestPrice(first);
      const secondPrice = getCheapestPrice(second);

      if (firstPrice === null && secondPrice !== null) return 1;
      if (firstPrice !== null && secondPrice === null) return -1;
      if (firstPrice !== secondPrice) return firstPrice - secondPrice;
      return compareTitleAndId(first, second);
    };
  } else if (sortBy === 'availability') {
    compareEvents = (first, second) => {
      const availabilityOrder = getAvailableSeats(second) - getAvailableSeats(first);
      return availabilityOrder || compareTitleAndId(first, second);
    };
  } else {
    throw new DomainError('Sort option must be date, price, or availability.', 'VALIDATION');
  }

  return mergeSort(summaries, compareEvents);
}

export function searchEvents(summaries, criteria = {}, sortBy) {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
