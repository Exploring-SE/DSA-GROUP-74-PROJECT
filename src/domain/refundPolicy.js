import { DomainError } from './errors.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function toMilliseconds(value, label) {
  let milliseconds;

  if (value instanceof Date) {
    milliseconds = value.getTime();
  } else if (typeof value === 'string') {
    milliseconds = Date.parse(value);
  } else if (typeof value === 'number') {
    milliseconds = value;
  } else {
    milliseconds = Number.NaN;
  }

  if (!Number.isFinite(milliseconds) || !Number.isSafeInteger(milliseconds)) {
    throw new DomainError(`${label} must be a valid date.`, 'VALIDATION');
  }

  return milliseconds;
}

export function calculateRefund({ amountCents, startsAt, now } = {}) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new DomainError(
      'Amount must be a nonnegative whole number of cents.',
      'VALIDATION',
    );
  }

  const startTime = toMilliseconds(startsAt, 'Event start');
  const nowTime = toMilliseconds(now, 'Current time');

  if (nowTime >= startTime) {
    throw new DomainError('The event has started.', 'EVENT_STARTED');
  }

  const timeBeforeStart = startTime - nowTime;

  if (timeBeforeStart >= 7 * MILLISECONDS_PER_DAY) {
    return Math.floor(amountCents);
  }
  if (timeBeforeStart >= 2 * MILLISECONDS_PER_DAY) {
    return Math.floor(amountCents / 2);
  }
  return 0;
}