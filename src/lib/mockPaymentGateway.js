import { DomainError } from '../domain/errors.js';

export function createMockPaymentGateway() {
  const gateway = {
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

    async processRefund(refund = {}) {
      const { amountCents } = refund ?? {};
      if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
        throw new DomainError('Refund amount must be a nonnegative whole number of cents.', 'VALIDATION');
      }
      return { status: 'success', amountCents };
    },
  };

  gateway.refund = gateway.processRefund;
  gateway.refundPayment = gateway.processRefund;
  return gateway;
}
