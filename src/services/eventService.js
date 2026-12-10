import { searchEvents } from '../domain/eventSearch.js';

export function createEventService(repository) {
  return {
    async createEvent(details, organizerId) {
      return repository.createEvent(details, organizerId);
    },

    async addTier(eventId, details) {
      return repository.addTier(eventId, details);
    },

    async publishEvent(eventId) {
      return repository.publishEvent(eventId);
    },

    async unpublishEvent(eventId) {
      return repository.unpublishEvent(eventId);
    },

    async listEvents(criteria = {}, sortBy = 'date') {
      const summaries = await repository.listEvents({ publishedOnly: true });
      return searchEvents(summaries, criteria, sortBy);
    },
  };
}
