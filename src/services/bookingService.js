import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';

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

export function createBookingService(repository, paymentGateway) {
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
      if (booking.status !== 'pending') {
        throw new DomainError('Only pending bookings can be cancelled.', 'INVALID_TRANSITION');
      }

      return repository.cancelBooking(booking.id);
    },

    async listBookings(userId) {
      requireIdentity(userId);
      return repository.listBookingsByUserId(userId);
    },
  };
}
