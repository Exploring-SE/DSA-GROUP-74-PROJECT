import { DomainError } from '../domain/errors.js';

export function createMockPaymentGateway() {
  return {
    async processPayment(payment = {}) {
      const { token, amountCents } = payment ?? {};
      if (!Number.isSafeInteger(amountCents) || amountCents < 1) {
        throw new DomainError('Amount must be a positive whole number of cents.', 'VALIDATION');
      }

      if (token === 'tok_success') {
        return { status: 'success' };
      }

      return { status: 'declined', code: 'PAYMENT_DECLINED' };
    },
  };
}
