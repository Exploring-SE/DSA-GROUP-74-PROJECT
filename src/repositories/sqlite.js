import {
  addTier as addDomainTier,
  bookTickets as bookDomainTickets,
  createEvent as createDomainEvent,
  createStore,
  findBookingByReference,
  listEventSummaries,
  publishEvent as publishDomainEvent,
  unpublishEvent as unpublishDomainEvent,
} from '../domain/inventory.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';
import { createDatabaseConnection } from '../db/connection.js';
import { newId, newReference } from '../domain/ids.js';

function mapEvent(row) {
  if (!row) return undefined;
  const event = {
    id: row.id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    date: row.date,
    published: Boolean(row.published),
  };
  if (row.organizer_id !== null && row.organizer_id !== undefined) {
    event.organizerId = row.organizer_id;
  }
  return event;
}

function mapTier(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    available: row.capacity - row.sold,
  };
}

function mapBooking(row) {
  if (!row) return undefined;
  const booking = {
    id: row.id,
    reference: row.reference,
    eventId: row.event_id,
    tierId: row.tier_id,
    customerName: row.customer_name,
    quantity: row.quantity,
    priceCents: row.price_cents,
    status: row.status,
    createdAt: row.created_at ?? null,
  };
  if (row.user_id !== null && row.user_id !== undefined) {
    booking.userId = row.user_id;
  }
  if (row.checked_in_at != null) booking.checkedInAt = row.checked_in_at;
  return booking;
}

function requireIdentity(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError(`${label} is required.`, 'AUTH_REQUIRED');
  }
}

function ensureUser(database, userId, role = 'attendee') {
  requireIdentity(userId, 'User identity');
  database.prepare(
    'INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)',
  ).run(userId, role);
}

function ensureOrganizer(database, organizerId) {
  requireIdentity(organizerId, 'Organizer identity');
  const existing = database.prepare('SELECT role FROM users WHERE id = ?').get(organizerId);
  if (!existing) {
    database.prepare(
      'INSERT INTO users (id, role) VALUES (?, ?)',
    ).run(organizerId, 'organizer');
    return;
  }

  if (existing.role !== 'organizer') {
    throw new DomainError('The authenticated user is not an organizer.', 'FORBIDDEN');
  }
}

function loadDomainStore(database) {
  const store = createStore();
  const eventRows = database.prepare(
    'SELECT id, organizer_id, title, city, venue, date, published FROM events',
  ).all();
  const tierRows = database.prepare(
    'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers',
  ).all();

  for (const row of eventRows) store.events.set(row.id, mapEvent(row));
  for (const row of tierRows) {
    const tier = mapTier(row);
    store.tiers.set(tier.id, tier);
  }
  return store;
}

function loadBookingStore(database, bookingId) {
  const store = loadDomainStore(database);
  const row = database.prepare(
    'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE id = ?',
  ).get(bookingId);
  if (row) {
    const booking = mapBooking(row);
    store.bookings.set(booking.id, booking);
    store.bookingsByReference.set(booking.reference, booking);
  }
  return { store, booking: row ? mapBooking(row) : undefined };
}

export function createSqliteRepository(databasePath) {
  const database = createDatabaseConnection(databasePath);

  return {
    async createEvent(details, organizerId) {
      const temporaryStore = createStore();
      const event = createDomainEvent(temporaryStore, details);
      if (organizerId !== undefined) {
        ensureOrganizer(database, organizerId);
        event.organizerId = organizerId;
      }
      database.prepare(
        'INSERT INTO events (id, organizer_id, title, city, venue, date, published) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(
        event.id,
        organizerId ?? null,
        event.title,
        event.city,
        event.venue,
        event.date,
        event.published ? 1 : 0,
      );
      return event;
    },

    async createUser(user) {
      database.prepare(
        'INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ).run(user.id, user.email, user.passwordHash, user.role);
      return { ...user };
    },

    async getUserByEmail(email) {
      const row = database.prepare(
        'SELECT id, email, password_hash, role FROM users WHERE email = ?',
      ).get(email);
      return row ? { id: row.id, email: row.email, passwordHash: row.password_hash, role: row.role } : undefined;
    },

    async getUserById(userId) {
      const row = database.prepare(
        'SELECT id, email, password_hash, role FROM users WHERE id = ?',
      ).get(userId);
      return row ? { id: row.id, email: row.email, passwordHash: row.password_hash, role: row.role } : undefined;
    },

    async getEvent(eventId) {
      return mapEvent(database.prepare(
        'SELECT id, organizer_id, title, city, venue, date, published FROM events WHERE id = ?',
      ).get(eventId));
    },

    async getEventDetails(eventId) {
      const event = mapEvent(database.prepare(
    'SELECT id, organizer_id, title, city, venue, date, published FROM events WHERE id = ?',
    ).get(eventId));

    if (!event) return undefined;

      const tiers = database.prepare(
    'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE event_id = ? ORDER BY rowid',
    ).all(eventId).map(mapTier);

    return { ...event, tiers };
    },

    async addTier(eventId, details) {
      const eventRow = database.prepare(
        'SELECT id, organizer_id, title, city, venue, date, published FROM events WHERE id = ?',
      ).get(eventId);
      const temporaryStore = createStore();
      if (eventRow) temporaryStore.events.set(eventId, mapEvent(eventRow));
      const tier = addDomainTier(temporaryStore, eventId, details);
      database.prepare(
        'INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, 0);
      return tier;
    },

    async getTier(tierId) {
      return mapTier(database.prepare(
        'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE id = ?',
      ).get(tierId));
    },

    async publishEvent(eventId) {
      const store = loadDomainStore(database);
      const event = publishDomainEvent(store, eventId);
      database.prepare('UPDATE events SET published = 1 WHERE id = ?').run(eventId);
      return event;
    },

    async unpublishEvent(eventId) {
      const store = loadDomainStore(database);
      const event = unpublishDomainEvent(store, eventId);
      database.prepare('UPDATE events SET published = 0 WHERE id = ?').run(eventId);
      return event;
    },

    async listEvents(options) {
      const store = loadDomainStore(database);
      return listEventSummaries(store, options);
    },

    async createBooking(details) {
      const tierRow = database.prepare(
        'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE id = ?',
      ).get(details?.tierId);
      const eventRow = tierRow
        ? database.prepare(
          'SELECT id, organizer_id, title, city, venue, date, published FROM events WHERE id = ?',
        ).get(tierRow.event_id)
        : undefined;
      const temporaryStore = createStore();
      if (eventRow) temporaryStore.events.set(eventRow.id, mapEvent(eventRow));
      if (tierRow) {
        const tier = mapTier(tierRow);
        // Domain validation still handles the tier and quantity rules. The
        // current availability decision is made by the atomic SQL update.
        tier.available = tier.capacity;
        temporaryStore.tiers.set(tier.id, tier);
      }

      const booking = bookDomainTickets(temporaryStore, details);
      if (details?.userId !== undefined) {
        ensureUser(database, details.userId);
        booking.userId = details.userId;
      }
      if (details?.createdAt !== undefined) {
        booking.createdAt = details.createdAt;
      }
      database.exec('BEGIN');
      try {
        const reservation = database.prepare(
          'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity',
        ).run(booking.quantity, booking.tierId, booking.quantity);

        if (reservation.changes !== 1) {
          throw new DomainError('Not enough tickets available.', 'SOLD_OUT');
        }

        database.prepare(
          'INSERT INTO bookings (id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, seats_released, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(
          booking.id,
          booking.reference,
          booking.eventId,
          booking.tierId,
          booking.userId ?? null,
          booking.customerName,
          booking.quantity,
          booking.priceCents,
          booking.status,
          0,
          booking.createdAt,
        );
        database.exec('COMMIT');
        return booking;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },

    async checkInPaidBooking(reference, eventId, checkedInAt) {
      const result = database.prepare(`
        UPDATE bookings
        SET status = 'checked_in', checked_in_at = ?
        WHERE reference = ? AND event_id = ? AND status = 'paid' AND checked_in_at IS NULL
      `).run(checkedInAt, reference, eventId);
      return result.changes === 1;
    },

    async getBookingByReference(reference) {
      return mapBooking(database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at, checked_in_at FROM bookings WHERE reference = ?',
      ).get(reference));
    },

    async updateBookingStatus(reference, nextStatus) {
      const row = database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE reference = ?',
      ).get(reference);
      if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');

      assertTransition(row.status, nextStatus);
      database.prepare('UPDATE bookings SET status = ? WHERE reference = ?').run(nextStatus, reference);
      return { ...mapBooking(row), status: nextStatus };
    },

    async compareAndSetBookingStatus(reference, expectedStatus, nextStatus) {
      const row = database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE reference = ?',
      ).get(reference);
      if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');
      if (row.status !== expectedStatus) {
        if (row.status === 'cancelled' || row.status === 'refunded') {
          throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
        }
        throw new DomainError('Booking status changed.', 'INVALID_TRANSITION');
      }
      assertTransition(row.status, nextStatus);
      const changed = database.prepare(
        'UPDATE bookings SET status = ? WHERE reference = ? AND status = ?',
      ).run(nextStatus, reference, expectedStatus);
      if (changed.changes !== 1) {
        throw new DomainError('Booking status changed.', 'INVALID_TRANSITION');
      }
      return { ...mapBooking(row), status: nextStatus };
    },

    async releaseBookingSeats(bookingId) {
      const row = database.prepare(
        'SELECT id, tier_id, quantity, seats_released FROM bookings WHERE id = ?',
      ).get(bookingId);
      if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');
      if (row.seats_released === 1) return mapBooking(database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE id = ?',
      ).get(bookingId));

      database.exec('BEGIN');
      try {
        const marked = database.prepare(
          'UPDATE bookings SET seats_released = 1 WHERE id = ? AND seats_released = 0',
        ).run(bookingId);
        if (marked.changes === 1) {
          database.prepare(
            'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
          ).run(row.quantity, row.tier_id, row.quantity);
        }
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }

      return mapBooking(database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE id = ?',
      ).get(bookingId));
    },

    async cancelBooking(bookingId) {
      const row = database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE id = ?',
      ).get(bookingId);
      if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');
      if (row.status === 'cancelled' || row.status === 'refunded') {
        throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
      }
      assertTransition(row.status, 'cancelled');
      database.prepare(
        'UPDATE bookings SET status = ? WHERE id = ? AND status = ?',
      ).run('cancelled', bookingId, row.status);
      return this.releaseBookingSeats(bookingId);
    },

    async listBookingsByUserId(userId) {
      return database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at, checked_in_at FROM bookings WHERE user_id = ? ORDER BY id',
      ).all(userId).map(mapBooking);
    },

    async listPendingBookings() {
      return database.prepare(
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at FROM bookings WHERE status = ?',
      ).all('pending').map(mapBooking);
    },

    async joinWaitlist(entry) {
      database.prepare(
        'INSERT INTO waitlist_entries (id, event_id, tier_id, user_id, customer_name, quantity) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(newId(), entry.eventId, entry.tierId, entry.userId, entry.customerName, entry.quantity);
      return { ...entry };
    },

    async listWaitlistEntries(tierId) {
      return database.prepare(
        'SELECT event_id, tier_id, user_id, customer_name, quantity FROM waitlist_entries WHERE tier_id = ? ORDER BY rowid',
      ).all(tierId);
    },

    async createWaitlistOffer(offer) {
      database.prepare(
        'INSERT INTO waitlist_offers (id, event_id, tier_id, user_id, customer_name, quantity, expires_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        offer.id,
        offer.eventId,
        offer.tierId,
        offer.userId,
        offer.customerName,
        offer.quantity,
        offer.expiresAt,
        offer.status,
      );
      database.prepare(
        'DELETE FROM waitlist_entries WHERE tier_id = ? AND user_id = ?',
      ).run(offer.tierId, offer.userId);
      return { ...offer };
    },

    async getWaitlistOffer(offerId) {
      const row = database.prepare(
        'SELECT id, event_id, tier_id, user_id, customer_name, quantity, expires_at AS expiresAt, status FROM waitlist_offers WHERE id = ?',
      ).get(offerId);
      return row ? { ...row } : undefined;
    },

    async listWaitlistOffers() {
      return database.prepare(
        'SELECT id, event_id, tier_id, user_id, customer_name, quantity, expires_at AS expiresAt, status FROM waitlist_offers',
      ).all();
    },

    async listWaitlistOffersForUser(userId) {
      return database.prepare(
        'SELECT id, event_id, tier_id, user_id, customer_name, quantity, expires_at AS expiresAt, status FROM waitlist_offers WHERE user_id = ?',
      ).all(userId);
    },

    async updateWaitlistOffer(offerId, changes) {
      if (Object.hasOwn(changes, 'status')) {
        database.prepare(
          'UPDATE waitlist_offers SET status = ? WHERE id = ?',
        ).run(changes.status, offerId);
      }
      return this.getWaitlistOffer(offerId);
    },

    async reserveSeats(tierId, quantity) {
      const changed = database.prepare(
        'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity',
      ).run(quantity, tierId, quantity);
      if (changed.changes !== 1) {
        throw new DomainError('There are not enough tickets available.', 'SOLD_OUT');
      }
      return mapTier(database.prepare(
        'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE id = ?',
      ).get(tierId));
    },

    async releaseOfferedSeats(tierId, quantity) {
      database.prepare(
        'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
      ).run(quantity, tierId, quantity);
      return mapTier(database.prepare(
        'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE id = ?',
      ).get(tierId));
    },

    async acceptWaitlistOffer(offer) {
      if (offer.status !== 'offered') {
        throw new DomainError('Waitlist offer is no longer available.', 'OFFER_EXPIRED');
      }
      const tier = await this.getTier(offer.tierId);
      let booking;
      database.exec('BEGIN');
      try {
        ensureUser(database, offer.userId);
        booking = {
          id: newId(),
          reference: newReference(),
          eventId: offer.eventId,
          tierId: offer.tierId,
          customerName: offer.customerName,
          quantity: offer.quantity,
          priceCents: tier.priceCents * offer.quantity,
          status: 'pending',
        };
        database.prepare(
          'UPDATE waitlist_offers SET status = ? WHERE id = ? AND status = ?',
        ).run('accepted', offer.id, 'offered');
        database.prepare(
          'INSERT INTO bookings (id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, seats_released) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(
          booking.id,
          booking.reference,
          booking.eventId,
          booking.tierId,
          offer.userId,
          booking.customerName,
          booking.quantity,
          tier.priceCents * booking.quantity,
          'pending',
          0,
        );
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      booking.userId = offer.userId;
      booking.status = 'pending';
      return booking;
    },

    async close() {
      database.close();
    },
  };
}
