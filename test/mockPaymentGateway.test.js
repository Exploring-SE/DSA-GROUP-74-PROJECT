import assert from 'node:assert/strict';
import test from 'node:test';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { DomainError } from '../src/domain/errors.js';

test('tok_success returns a successful payment result', async () => {
  const gateway = createMockPaymentGateway();

  assert.deepEqual(await gateway.processPayment({ token: 'tok_success', amountCents: 2500 }), {
    status: 'success',
  });
});

test('tok_declined returns a declined payment result', async () => {
  const gateway = createMockPaymentGateway();

  assert.deepEqual(await gateway.processPayment({ token: 'tok_declined', amountCents: 2500 }), {
    status: 'declined',
    code: 'PAYMENT_DECLINED',
  });
});

test('unknown and missing tokens return the declined response', async () => {
  const gateway = createMockPaymentGateway();

  for (const payment of [
    { token: 'tok_unknown', amountCents: 2500 },
    { amountCents: 2500 },
  ]) {
    assert.deepEqual(await gateway.processPayment(payment), {
      status: 'declined',
      code: 'PAYMENT_DECLINED',
    });
  }
});

test('invalid payment amounts are rejected', async () => {
  const gateway = createMockPaymentGateway();

  for (const amountCents of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, undefined]) {
    await assert.rejects(
      () => gateway.processPayment({ token: 'tok_success', amountCents }),
      (error) => error instanceof DomainError && error.code === 'VALIDATION',
    );
  }

  await assert.rejects(
    () => gateway.processPayment(null),
    (error) => error instanceof DomainError && error.code === 'VALIDATION',
  );
});

test('processPayment returns a promise', () => {
  const gateway = createMockPaymentGateway();
  const result = gateway.processPayment({ token: 'tok_success', amountCents: 1 });

  assert.equal(result instanceof Promise, true);
  return result;
});

test('refund methods validate and return successful refund results', async () => {
  const gateway = createMockPaymentGateway();

  assert.deepEqual(await gateway.processRefund({ amountCents: 2500 }), {
    status: 'success',
    amountCents: 2500,
  });
  assert.deepEqual(await gateway.refundPayment({ amountCents: 0 }), {
    status: 'success',
    amountCents: 0,
  });
  await assert.rejects(
    () => gateway.processRefund({ amountCents: -1 }),
    (error) => error instanceof DomainError && error.code === 'VALIDATION',
  );
});
