import { DomainError } from '../domain/errors.js';
import { createClock } from '../lib/clock.js';

export function createWaitlistService(repository, clock = createClock(), offerTimeMs = 15 * 60 * 1000) {
  return {
    async joinWaitlist({ eventId, tierId, userId, customerName, quantity = 1 } = {}) {
      if (typeof userId !== 'string' || userId.trim() === '') {
        throw new DomainError('An attendee identity is required.', 'AUTH_REQUIRED');
      }
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('Event was not found.', 'NOT_FOUND');
      const tier = await repository.getTier(tierId);
      if (!tier || tier.eventId !== eventId) {
        throw new DomainError('Tier was not found.', 'NOT_FOUND');
      }
      if (tier.available > 0) {
        throw new DomainError('The tier is not sold out.', 'NOT_SOLD_OUT');
      }
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
        throw new DomainError('Quantity must be a whole number from 1 to 10.', 'VALIDATION');
      }

      const entries = typeof repository.listWaitlistEntries === 'function'
        ? await repository.listWaitlistEntries(tierId)
        : [];
      if (entries.some((entry) => entry.userId === userId)) {
        throw new DomainError('Attendee is already on the waitlist.', 'ALREADY_ON_WAITLIST');
      }

      if (typeof repository.joinWaitlist === 'function') {
        return repository.joinWaitlist({
          eventId,
          tierId,
          userId,
          customerName: customerName || userId,
          quantity,
        });
      }
      throw new DomainError('Waitlist is not supported by this repository.', 'INVALID_STATE');
    },
  };
}
