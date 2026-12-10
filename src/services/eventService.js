import { searchEvents } from '../domain/eventSearch.js';
import { DomainError } from '../domain/errors.js';

async function ownedEvent(repository, eventId, organizerId) {
  const event = await repository.getEvent(eventId);
  if (!event) throw new DomainError('Event was not found.', 'NOT_FOUND');
  if (event.organizerId !== organizerId) {
    throw new DomainError('You are not allowed to modify this event.', 'FORBIDDEN');
  }
  return event;
}

export function createEventService(repository) {
  return {
    async createEvent(details, organizerId) {
      return repository.createEvent(details, organizerId);
    },

    async getEvent(eventId) {
      const event = await repository.getEventDetails(eventId);

      if (!event || !event.published) {
        throw new DomainError('Event was not found.', 'NOT_FOUND');
      }

      return event;
    },

    async addTier(eventId, details, organizerId) {
      await ownedEvent(repository, eventId, organizerId);
      return repository.addTier(eventId, details);
    },

    async publishEvent(eventId, organizerId) {
      await ownedEvent(repository, eventId, organizerId);
      return repository.publishEvent(eventId);
    },

    async unpublishEvent(eventId, organizerId) {
      await ownedEvent(repository, eventId, organizerId);
      return repository.unpublishEvent(eventId);
    },

    async listEvents(criteria = {}, sortBy = 'date') {
      const summaries = await repository.listEvents({ publishedOnly: true });
      return searchEvents(summaries, criteria, sortBy);
    },
  };
}
