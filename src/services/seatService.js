import { DomainError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { createClock } from '../lib/clock.js';

export function createSeatService(repository, clock = createClock(), offerTimeMs = 15 * 60 * 1000) {
  async function expireOffer(offer) {
    if (offer.status !== 'offered') return offer;
    if (clock.now() < offer.expiresAt) return offer;

    if (typeof repository.expireWaitlistOffer === 'function') {
      const expired = await repository.expireWaitlistOffer(offer.id, clock.now());
      return expired ? { ...offer, status: 'expired' } : undefined;
    }
    await repository.updateWaitlistOffer(offer.id, { status: 'expired' });
    if (typeof repository.releaseOfferedSeats === 'function') {
      await repository.releaseOfferedSeats(offer.tierId, offer.quantity);
    }
    return { ...offer, status: 'expired' };
  }

  return {
    async offerNext(eventId, tierId) {
      const tier = await repository.getTier(tierId);
      if (!tier || tier.eventId !== eventId) {
        throw new DomainError('Tier was not found.', 'NOT_FOUND');
      }

      if (typeof repository.createNextWaitlistOffer === 'function') {
        return repository.createNextWaitlistOffer(
          eventId,
          tierId,
          clock.now() + offerTimeMs,
        );
      }

      const entries = typeof repository.listWaitlistEntries === 'function'
        ? await repository.listWaitlistEntries(tierId)
        : [];
      const current = entries.find((entry) => entry.eventId === eventId);
      if (!current || current.quantity > tier.available) return undefined;

      if (typeof repository.reserveSeats === 'function') {
        await repository.reserveSeats(tierId, current.quantity);
      } else {
        tier.available -= current.quantity;
      }

      return repository.createWaitlistOffer({
        id: newId(),
        eventId,
        tierId,
        userId: current.userId,
        customerName: current.customerName,
        quantity: current.quantity,
        expiresAt: clock.now() + offerTimeMs,
        status: 'offered',
      });
    },

    async expireOffers() {
      if (typeof repository.listWaitlistOffers !== 'function') return [];
      const offers = await repository.listWaitlistOffers();
      const expired = [];
      for (const offer of offers) {
          if (offer.status === 'offered' && clock.now() >= offer.expiresAt) {
          const expiredOffer = await expireOffer(offer);
          if (!expiredOffer) continue;
          const nextOffer = await this.offerNext(offer.eventId, offer.tierId);
          expired.push(nextOffer ? { expired: offer.id, next: nextOffer } : { expired: offer.id });
        }
      }
      return expired;
    },

    async acceptOffer(offerId, userId) {
      const offer = await repository.getWaitlistOffer(offerId);
      if (!offer) throw new DomainError('Waitlist offer was not found.', 'NOT_FOUND');
      if (offer.userId !== userId) {
        throw new DomainError('You are not allowed to accept this offer.', 'FORBIDDEN');
      }
      if (typeof repository.acceptWaitlistOffer === 'function') {
        try {
          return await repository.acceptWaitlistOffer(offer.id, userId, clock.now());
        } catch (error) {
          if (error?.code !== 'OFFER_EXPIRED') throw error;
          await this.offerNext(offer.eventId, offer.tierId);
          throw error;
        }
      }
      if (offer.status !== 'offered') {
        throw new DomainError('Waitlist offer has expired.', 'OFFER_EXPIRED');
      }
      return repository.acceptWaitlistOffer(offer);
    },
  };
}
