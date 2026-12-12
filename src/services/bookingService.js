import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { createClock } from '../lib/clock.js';

function requireIdentity(userId) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new DomainError('An x-user-id header is required.', 'AUTH_REQUIRED');
  }
}

function requireRecord(record, label) {
  if (!record) throw new DomainError(`${label} was not found.`, 'NOT_FOUND');
  return record;
}

function requireOwner(ownerId, userId) {
  if (ownerId !== userId) {
    throw new DomainError('You are not allowed to access this booking.', 'FORBIDDEN');
  }
}

export function createBookingService(repository, paymentGateway, clock = createClock()) {
  async function getOwnedBooking(reference, userId) {
    requireIdentity(userId);
    const booking = requireRecord(
      await repository.getBookingByReference(reference),
      'Booking',
    );
    requireOwner(booking.userId, userId);
    return booking;
  }

  return {
    async createBooking({ userId, ...details } = {}) {
      requireIdentity(userId);
      const event = requireRecord(await repository.getEvent(details.eventId), 'Event');
      if (!event.published) {
        throw new DomainError('Event is not published.', 'INVALID_STATE');
      }

      const tier = requireRecord(await repository.getTier(details.tierId), 'Tier');
      if (tier.eventId !== event.id) {
        throw new DomainError('Tier was not found for this event.', 'NOT_FOUND');
      }

      return repository.createBooking({ ...details, userId });
    },

    async payBooking(reference, userId, payment = {}) {
      const booking = await getOwnedBooking(reference, userId);
      assertTransition(booking.status, 'paid');
      const paymentDetails = payment ?? {};

      if (
        Object.hasOwn(paymentDetails, 'cardNumber') ||
        Object.hasOwn(paymentDetails, 'cvv') ||
        Object.hasOwn(paymentDetails, 'expiryDate')
      ) {
        throw new DomainError('Only mock payment tokens are accepted.', 'VALIDATION');
      }

      const result = await paymentGateway.processPayment({
        token: paymentDetails.token,
        amountCents: booking.priceCents,
      });
      if (result.status === 'declined') {
        throw new DomainError('Payment was declined.', result.code);
      }

      return repository.updateBookingStatus(reference, 'paid');
    },

    async cancelBooking(reference, userId) {
      const booking = await getOwnedBooking(reference, userId);
      const wasPaid = booking.status === 'paid';
      if (booking.status !== 'pending' && !wasPaid) {
        if (booking.status === 'cancelled' || booking.status === 'refunded') {
          throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
        }
        throw new DomainError('Booking cannot be cancelled.', 'INVALID_TRANSITION');
      }

      let refundCents = 0;
      if (wasPaid) {
        const event = requireRecord(await repository.getEvent(booking.eventId), 'Event');
        refundCents = calculateRefund({
          amountCents: booking.priceCents,
          startsAt: event.date,
          now: clock.now(),
        });
      }

      let cancelled;
      if (typeof repository.compareAndSetBookingStatus === 'function') {
        cancelled = await repository.compareAndSetBookingStatus(
          reference,
          booking.status,
          'cancelled',
        );
      } else {
        assertTransition(booking.status, 'cancelled');
        cancelled = await repository.updateBookingStatus(reference, 'cancelled');
      }

      if (wasPaid) {
        const refund = paymentGateway.refundPayment
          ?? paymentGateway.processRefund
          ?? paymentGateway.refund;
        if (typeof refund !== 'function') {
          throw new DomainError('Payment gateway does not support refunds.', 'INVALID_STATE');
        }
        const result = await refund.call(paymentGateway, { amountCents: refundCents });
        if (result.status !== 'success') {
          throw new DomainError('Refund failed.', result.code ?? 'REFUND_FAILED');
        }
      }

      if (typeof repository.releaseBookingSeats === 'function') {
        return repository.releaseBookingSeats(cancelled.id);
      }

      return cancelled;
    },

    async listBookings(userId) {
      requireIdentity(userId);
      return repository.listBookingsByUserId(userId);
    },
  };
}
