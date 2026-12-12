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

function publicBooking(booking) {
  if (!booking) return booking;
  const result = { ...booking };
  delete result.refundStatus;
  delete result.refundCents;
  delete result.refundStartedAt;
  return result;
}

export function createBookingService(repository, paymentGateway, clock = createClock(), seatService) {
  async function getOwnedBooking(reference, userId) {
    requireIdentity(userId);
    const booking = requireRecord(
      await repository.getBookingByReference(reference),
      'Booking',
    );
    requireOwner(booking.userId, userId);
    return booking;
  }

  async function offerReleasedSeats(booking) {
    if (!seatService || typeof seatService.offerNext !== 'function') return undefined;
    const tier = await repository.getTier(booking.tierId);
    if (!tier) return undefined;
    return seatService.offerNext(tier.eventId, booking.tierId);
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
      if (booking.status === 'cancelled' && booking.cancellationReason === 'expired') {
        throw new DomainError('This booking expired before payment.', 'BOOKING_EXPIRED');
      }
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
      if (booking.status === 'pending') {
        let finalBooking;
        if (typeof repository.cancelAndReleaseBooking === 'function') {
          finalBooking = await repository.cancelAndReleaseBooking(reference, 'pending');
        } else {
          const cancelled = typeof repository.compareAndSetBookingStatus === 'function'
            ? await repository.compareAndSetBookingStatus(reference, 'pending', 'cancelled')
            : await repository.updateBookingStatus(reference, 'cancelled');
          finalBooking = typeof repository.releaseBookingSeats === 'function'
            ? await repository.releaseBookingSeats(cancelled.id)
            : cancelled;
        }
        await offerReleasedSeats(finalBooking);
        return finalBooking;
      }

      if (booking.status !== 'paid') {
        if (booking.status === 'cancelled' || booking.status === 'refunded') {
          throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
        }
        throw new DomainError('Booking cannot be cancelled.', 'INVALID_TRANSITION');
      }

      const event = requireRecord(await repository.getEvent(booking.eventId), 'Event');
      const refundCents = calculateRefund({
        amountCents: booking.priceCents,
        startsAt: event.date,
        now: clock.now(),
      });

      if (typeof repository.claimRefund !== 'function' || typeof repository.completeRefund !== 'function') {
        throw new DomainError('Refund lifecycle is not supported by this repository.', 'INVALID_STATE');
      }
      const claim = await repository.claimRefund(reference, refundCents, clock.now());
      if (claim.inProgress) {
        throw new DomainError('A refund is already being processed.', 'REFUND_IN_PROGRESS');
      }
      if (!claim.claimed) {
        if (claim.booking?.status === 'cancelled' || claim.booking?.status === 'refunded') {
          throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
        }
        throw new DomainError('Booking cannot be cancelled.', 'INVALID_TRANSITION');
      }

      const claimedRefundCents = claim.refundCents ?? refundCents;
      const refund = paymentGateway.refundPayment
        ?? paymentGateway.processRefund
        ?? paymentGateway.refund;
      if (typeof refund !== 'function') {
        await repository.markRefundFailed(reference);
        throw new DomainError('Payment gateway does not support refunds.', 'INVALID_STATE');
      }

      let result;
      try {
        result = await refund.call(paymentGateway, {
          amountCents: claimedRefundCents,
          idempotencyKey: reference,
        });
      } catch (error) {
        await repository.markRefundFailed(reference);
        throw error;
      }
      if (result.status !== 'success') {
        await repository.markRefundFailed(reference);
        throw new DomainError('Refund failed.', result.code ?? 'REFUND_FAILED');
      }

      const cancelled = await repository.completeRefund(reference, claimedRefundCents);
      await offerReleasedSeats(cancelled);
      return publicBooking(cancelled);
    },

    async listBookings(userId) {
      requireIdentity(userId);
      return repository.listBookingsByUserId(userId);
    },
  };
}
