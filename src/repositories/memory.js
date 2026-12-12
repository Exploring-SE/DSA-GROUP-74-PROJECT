import {
  addTier as addDomainTier,
  bookTickets,
  createEvent as createDomainEvent,
  createStore,
  findBookingByReference,
  listEventSummaries,
  publishEvent as publishDomainEvent,
  unpublishEvent as unpublishDomainEvent,
} from '../domain/inventory.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';

export function createMemoryRepository() {
  const store = createStore();
  const users = new Map();
  const releasedBookingIds = new Set();
  const releasedOfferIds = new Set();
  const waitlistEntries = new Map();
  const waitlistOffers = new Map();

  return {
    async createUser(user) {
      const record = { ...user };
      users.set(record.id, record);
      return record;
    },

    async getUserByEmail(email) {
      return [...users.values()].find((user) => user.email === email);
    },

    async getUserById(userId) {
      return users.get(userId);
    },

    async createEvent(details, organizerId) {
      const event = createDomainEvent(store, details);
      if (organizerId !== undefined) event.organizerId = organizerId;
      return event;
    },

    async getEvent(eventId) {
      return store.events.get(eventId);
    },

    async getEventDetails(eventId) {
      const event = store.events.get(eventId);
      if (!event) return undefined;

      const tiers = [...store.tiers.values()].filter(
        (tier) => tier.eventId === eventId,
      );

      return { ...event, tiers };
    },

    async addTier(eventId, details) {
      return addDomainTier(store, eventId, details);
    },

    async getTier(tierId) {
      return store.tiers.get(tierId);
    },

    async publishEvent(eventId) {
      return publishDomainEvent(store, eventId);
    },

    async unpublishEvent(eventId) {
      return unpublishDomainEvent(store, eventId);
    },

    async listEvents(options) {
      return listEventSummaries(store, options);
    },

    async createBooking(details) {
      const booking = bookTickets(store, details);
      if (details?.userId !== undefined) booking.userId = details.userId;
      return booking;
    },

    async claimRefund(reference, refundCents) {
      const booking = findBookingByReference(store, reference);
      if (!booking) throw new DomainError('Booking was not found.', 'NOT_FOUND');
      if (booking.status !== 'paid' || booking.refundStatus === 'succeeded') {
        return { claimed: false, booking };
      }
      if (booking.refundStatus === 'processing') {
        return { claimed: false, inProgress: true, booking };
      }
      booking.refundStatus = 'processing';
      booking.refundCents ??= refundCents;
      return { claimed: true, refundCents: booking.refundCents, booking };
    },

    async markRefundFailed(reference) {
      const booking = findBookingByReference(store, reference);
      if (booking?.refundStatus === 'processing') booking.refundStatus = 'failed';
      return booking;
    },

    async completeRefund(reference, refundCents) {
      const booking = findBookingByReference(store, reference);
      if (!booking) throw new DomainError('Booking was not found.', 'NOT_FOUND');
      if (booking.status === 'cancelled' && booking.refundStatus === 'succeeded') return booking;
      if (booking.status !== 'paid' || booking.refundStatus !== 'processing') {
        throw new DomainError('Refund is not ready to complete.', 'INVALID_STATE');
      }
      booking.refundStatus = 'succeeded';
      booking.refundCents = refundCents;
      booking.status = 'cancelled';
      await this.releaseBookingSeats(booking.id);
      return booking;
    },

    async getBookingByReference(reference) {
      return findBookingByReference(store, reference);
    },

    async updateBookingStatus(reference, nextStatus) {
      const booking = findBookingByReference(store, reference);
      if (!booking) {
        throw new DomainError('Booking was not found.', 'NOT_FOUND');
      }

      assertTransition(booking.status, nextStatus);
      booking.status = nextStatus;
      return booking;
    },

    async compareAndSetBookingStatus(reference, expectedStatus, nextStatus) {
      const booking = findBookingByReference(store, reference);
      if (!booking) {
        throw new DomainError('Booking was not found.', 'NOT_FOUND');
      }
      if (booking.status !== expectedStatus) {
        if (booking.status === 'cancelled' || booking.status === 'refunded') {
          throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
        }
        throw new DomainError('Booking status changed.', 'INVALID_TRANSITION');
      }
      assertTransition(booking.status, nextStatus);
      booking.status = nextStatus;
      return booking;
    },

    async cancelAndReleaseBooking(reference, expectedStatus = 'pending', reason = 'manual') {
      const booking = findBookingByReference(store, reference);
      if (!booking) throw new DomainError('Booking was not found.', 'NOT_FOUND');
      if (booking.status !== expectedStatus) {
        if (booking.status === 'cancelled' || booking.status === 'refunded') {
          throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
        }
        throw new DomainError('Booking status changed.', 'INVALID_TRANSITION');
      }
      booking.status = 'cancelled';
      Object.defineProperty(booking, 'cancellationReason', {
        value: reason,
        writable: true,
        configurable: true,
        enumerable: false,
      });
      return this.releaseBookingSeats(booking.id);
    },

    async releaseBookingSeats(bookingId) {
      const booking = store.bookings.get(bookingId);
      if (!booking) {
        throw new DomainError('Booking was not found.', 'NOT_FOUND');
      }
      if (releasedBookingIds.has(bookingId)) return booking;

      const tier = store.tiers.get(booking.tierId);
      if (!tier) {
        throw new DomainError('Tier was not found.', 'NOT_FOUND');
      }
      tier.available = Math.min(tier.capacity, tier.available + booking.quantity);
      releasedBookingIds.add(bookingId);
      return booking;
    },

    async cancelBooking(bookingId) {
      const booking = store.bookings.get(bookingId);
      if (!booking) {
        throw new DomainError('Booking was not found.', 'NOT_FOUND');
      }
      if (booking.status === 'cancelled' || booking.status === 'refunded') {
        throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
      }
      assertTransition(booking.status, 'cancelled');
      booking.status = 'cancelled';
      if (!releasedBookingIds.has(bookingId)) {
        const tier = store.tiers.get(booking.tierId);
        tier.available = Math.min(tier.capacity, tier.available + booking.quantity);
        releasedBookingIds.add(bookingId);
      }
      return booking;
    },

    async listBookingsByUserId(userId) {
      return [...store.bookings.values()]
        .filter((booking) => booking.userId === userId)
        .map(({ refundStatus, refundCents, refundStartedAt, ...booking }) => booking);
    },

    async listPendingBookings() {
      return [...store.bookings.values()]
        .filter((booking) => booking.status === 'pending')
        .map((booking) => ({ ...booking }));
    },

    async joinWaitlist(entry) {
      const entries = waitlistEntries.get(entry.tierId) ?? [];
      if (entries.some((item) => item.userId === entry.userId)) {
        throw new DomainError('Attendee is already on the waitlist.', 'ALREADY_ON_WAITLIST');
      }
      entries.push({ ...entry });
      waitlistEntries.set(entry.tierId, entries);
      return entries[entries.length - 1];
    },

    async listWaitlistEntries(tierId) {
      return [...(waitlistEntries.get(tierId) ?? [])].map((entry) => ({ ...entry }));
    },

    async listWaitlistTierIds() {
      return [...waitlistEntries.entries()]
        .filter(([, entries]) => entries.length > 0)
        .map(([tierId]) => tierId);
    },

    async createNextWaitlistOffer(eventId, tierId, expiresAt) {
      const active = [...waitlistOffers.values()].find(
        (offer) => offer.tierId === tierId && offer.status === 'offered',
      );
      if (active) return undefined;
      const tier = store.tiers.get(tierId);
      const entry = (waitlistEntries.get(tierId) ?? [])[0];
      if (!tier || !entry || entry.quantity > tier.available) return undefined;
      tier.available -= entry.quantity;
      const offer = {
        id: `${Date.now()}-${Math.random()}`,
        eventId,
        tierId,
        userId: entry.userId,
        customerName: entry.customerName,
        quantity: entry.quantity,
        expiresAt,
        status: 'offered',
      };
      waitlistOffers.set(offer.id, offer);
      waitlistEntries.set(tierId, (waitlistEntries.get(tierId) ?? []).slice(1));
      return { ...offer };
    },

    async createWaitlistOffer(offer) {
      const record = { ...offer };
      waitlistOffers.set(record.id, record);
      const entries = waitlistEntries.get(record.tierId) ?? [];
      const remaining = entries.filter((entry) => entry.userId !== record.userId);
      waitlistEntries.set(record.tierId, remaining);
      return { ...record };
    },

    async getWaitlistOffer(offerId) {
      const offer = waitlistOffers.get(offerId);
      return offer ? { ...offer } : undefined;
    },

    async updateWaitlistOffer(offerId, changes) {
      const offer = waitlistOffers.get(offerId);
      if (!offer) throw new DomainError('Waitlist offer was not found.', 'NOT_FOUND');
      Object.assign(offer, changes);
      return { ...offer };
    },

    async expireWaitlistOffer(offerId, now) {
      const offer = waitlistOffers.get(offerId);
      if (!offer || offer.status !== 'offered' || offer.expiresAt > now) return false;
      offer.status = 'expired';
      if (!releasedOfferIds.has(offerId)) {
        const tier = store.tiers.get(offer.tierId);
        tier.available = Math.min(tier.capacity, tier.available + offer.quantity);
        releasedOfferIds.add(offerId);
      }
      return true;
    },

    async acceptWaitlistOffer(offerOrId, userId, now = Date.now()) {
      const offer = typeof offerOrId === 'string'
        ? waitlistOffers.get(offerOrId)
        : waitlistOffers.get(offerOrId.id);
      if (!offer) throw new DomainError('Waitlist offer was not found.', 'NOT_FOUND');
      const expectedUserId = typeof offerOrId === 'string' ? userId : offer.userId;
      if (offer.userId !== expectedUserId) {
        throw new DomainError('You are not allowed to accept this offer.', 'FORBIDDEN');
      }
      if (offer.status !== 'offered' || now >= offer.expiresAt) {
        if (offer.status === 'offered') await this.expireWaitlistOffer(offer.id, now);
        throw new DomainError('Waitlist offer is no longer available.', 'OFFER_EXPIRED');
      }
      const tier = store.tiers.get(offer.tierId);
      tier.available += offer.quantity;
      const booking = bookTickets(store, {
        eventId: offer.eventId,
        tierId: offer.tierId,
        customerName: offer.customerName,
        quantity: offer.quantity,
      });
      booking.userId = offer.userId;
      offer.status = 'accepted';
      const storedOffer = waitlistOffers.get(offer.id);
      if (storedOffer) storedOffer.status = 'accepted';
      return booking;
    },

    async reserveSeats(tierId, quantity) {
      const tier = store.tiers.get(tierId);
      if (!tier || tier.available < quantity) {
        throw new DomainError('There are not enough tickets available.', 'SOLD_OUT');
      }
      tier.available -= quantity;
      return tier;
    },

    async releaseOfferedSeats(tierId, quantity) {
      const tier = store.tiers.get(tierId);
      if (!tier) throw new DomainError('Tier was not found.', 'NOT_FOUND');
      tier.available = Math.min(tier.capacity, tier.available + quantity);
      return tier;
    },

    async listWaitlistOffers() {
      return [...waitlistOffers.values()].map((offer) => ({ ...offer }));
    },

    async listWaitlistOffersForUser(userId) {
      return [...waitlistOffers.values()]
        .filter((offer) => offer.userId === userId)
        .map((offer) => ({ ...offer }));
    },

  };
}
