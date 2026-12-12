import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

export function createCheckinService(repository, now = () => new Date()) {
  return {
    async checkIn({ token, eventId }) {
      if (typeof eventId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(eventId)) {
        throw new DomainError('Select a valid event.', 'VALIDATION');
      }
      const { reference } = verifyTicketToken(typeof token === 'string' ? token.trim() : token);
      if (typeof repository.checkInPaidBooking !== 'function') {
        throw new DomainError('Check-in requires the SQLite repository.', 'CONFIGURATION');
      }
      const checkedInAt = now().toISOString();

      // SQLite decides whether admission is possible. The read below explains only failed writes.
      if (await repository.checkInPaidBooking(reference, eventId, checkedInAt)) {
        return { reference, eventId, checkedInAt };
      }
      const booking = await repository.getBookingByReference(reference);
      if (!booking) throw new DomainError('The ticket token is invalid.', 'INVALID');
      if (booking.eventId !== eventId) {
        throw new DomainError('This ticket belongs to a different event.', 'WRONG_EVENT');
      }
      if (booking.status === 'checked_in') {
        const duplicate = new DomainError('This ticket has already been checked in.', 'DUPLICATE');
        duplicate.checkedInAt = booking.checkedInAt ?? null;
        throw duplicate;
      }
      if (booking.status === 'cancelled') {
        throw new DomainError('This booking was cancelled.', 'CANCELLED');
      }
      if (booking.status === 'refunded') {
        throw new DomainError('This booking was refunded.', 'REFUNDED');
      }
      throw new DomainError('This booking is not eligible for admission.', 'UNPAID');
    },
  };
}
