import { DomainError } from './errors.js';

const TRANSITIONS = Object.freeze({
  pending: Object.freeze(['paid', 'cancelled']),
  paid: Object.freeze(['checked_in', 'refunded', 'cancelled']),
  cancelled: Object.freeze([]),
  refunded: Object.freeze([]),
  checked_in: Object.freeze([]),
});

function isKnownState(state) {
  return typeof state === 'string' && Object.hasOwn(TRANSITIONS, state);
}

export function canTransition(from, to) {
  return isKnownState(from) && TRANSITIONS[from].includes(to);
}

export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new DomainError(
      `Booking cannot transition from ${String(from)} to ${String(to)}.`,
      'INVALID_TRANSITION',
    );
  }
}
