import assert from 'node:assert/strict';
import test from 'node:test';
import { DomainError } from '../src/domain/errors.js';
import { assertTransition, canTransition } from '../src/domain/bookingStateMachine.js';

const allowedTransitions = [
  ['pending', 'paid'],
  ['pending', 'cancelled'],
  ['paid', 'checked_in'],
  ['paid', 'refunded'],
  ['paid', 'cancelled'],
];

for (const [from, to] of allowedTransitions) {
  test(`allows ${from} to ${to}`, () => {
    assert.equal(canTransition(from, to), true);
    assert.doesNotThrow(() => assertTransition(from, to));
  });
}

const finalStates = ['cancelled', 'refunded', 'checked_in'];
const states = ['pending', 'paid', 'cancelled', 'refunded', 'checked_in'];

for (const state of finalStates) {
  test(`${state} is a final state`, () => {
    for (const destination of states) {
      assert.equal(canTransition(state, destination), false);
      assert.throws(
        () => assertTransition(state, destination),
        (error) => error instanceof DomainError && error.code === 'INVALID_TRANSITION',
      );
    }
  });
}

test('rejects every invalid state transition', () => {
  const invalidTransitions = [
    ['paid', 'pending'],
    ['cancelled', 'paid'],
    ['refunded', 'paid'],
    ['checked_in', 'paid'],
    ['pending', 'pending'],
    ['unknown', 'paid'],
    ['pending', 'unknown'],
  ];

  for (const [from, to] of invalidTransitions) {
    assert.equal(canTransition(from, to), false);
    assert.throws(
      () => assertTransition(from, to),
      (error) => error instanceof DomainError && error.code === 'INVALID_TRANSITION',
    );
  }
});
