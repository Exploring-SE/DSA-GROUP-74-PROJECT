import {
  addTier as addDomainTier,
  bookTickets,
  cancelBooking as cancelDomainBooking,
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

    async cancelBooking(bookingId) {
      return cancelDomainBooking(store, bookingId);
    },

    async listBookingsByUserId(userId) {
      return [...store.bookings.values()].filter((booking) => booking.userId === userId);
    },
  };
}
