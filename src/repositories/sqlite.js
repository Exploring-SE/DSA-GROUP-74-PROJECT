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
  if (row.cancellation_reason != null) {
    Object.defineProperty(booking, 'cancellationReason', {
      value: row.cancellation_reason,
      enumerable: false,
    });
  }
  return booking;
}

function isUniqueConstraint(error) {
  return error?.code === 'SQLITE_CONSTRAINT_UNIQUE'
    || error?.code === 'SQLITE_CONSTRAINT'
    || /UNIQUE constraint failed/i.test(error?.message ?? '');
}

function expiredOfferError() {
  return new DomainError('Waitlist offer has expired.', 'OFFER_EXPIRED');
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
        'SELECT id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, created_at, checked_in_at, refund_status, refund_cents, refund_started_at, cancellation_reason FROM bookings WHERE reference = ?',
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

    async cancelAndReleaseBooking(reference, expectedStatus = 'pending', reason = 'manual') {
      database.exec('BEGIN IMMEDIATE');
      try {
        const row = database.prepare(`
          SELECT id, reference, event_id, tier_id, user_id, customer_name,
            quantity, price_cents, status, created_at, checked_in_at,
            refund_status, refund_cents, refund_started_at, cancellation_reason
          FROM bookings WHERE reference = ?
        `).get(reference);
        if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');
        if (row.status !== expectedStatus) {
          if (row.status === 'cancelled' || row.status === 'refunded') {
            throw new DomainError('Booking is already cancelled.', 'ALREADY_CANCELLED');
          }
          throw new DomainError('Booking status changed.', 'INVALID_TRANSITION');
        }
        const changed = database.prepare(`
          UPDATE bookings
          SET status = 'cancelled', seats_released = 1, cancellation_reason = ?
          WHERE reference = ? AND status = ? AND seats_released = 0
        `).run(reason, reference, expectedStatus);
        if (changed.changes !== 1) throw new DomainError('Booking status changed.', 'INVALID_TRANSITION');
        const released = database.prepare(
          'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
        ).run(row.quantity, row.tier_id, row.quantity);
        if (released.changes !== 1) throw new DomainError('Booking inventory is inconsistent.', 'INVALID_STATE');
        database.exec('COMMIT');
        return this.getBookingByReference(reference);
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        throw error;
      }
    },

    async claimRefund(reference, refundCents, now, recoveryAfterMs = 5 * 60 * 1000) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const row = database.prepare(`
          SELECT id, reference, event_id, tier_id, user_id, customer_name,
            quantity, price_cents, status, created_at, checked_in_at,
            refund_status, refund_cents, refund_started_at
          FROM bookings WHERE reference = ?
        `).get(reference);
        if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');

        if (row.status !== 'paid' || row.refund_status === 'succeeded') {
          database.exec('COMMIT');
          return { claimed: false, booking: mapBooking(row) };
        }
        if (
          row.refund_status === 'processing'
          && Number.isFinite(row.refund_started_at)
          && now - row.refund_started_at < recoveryAfterMs
        ) {
          database.exec('COMMIT');
          return { claimed: false, inProgress: true, booking: mapBooking(row) };
        }

        const claimed = database.prepare(`
          UPDATE bookings
          SET refund_status = 'processing', refund_cents = COALESCE(refund_cents, ?), refund_started_at = ?
          WHERE reference = ? AND status = 'paid'
            AND (
              refund_status IN ('none', 'failed')
              OR (refund_status = 'processing' AND refund_started_at <= ?)
            )
        `).run(refundCents, now, reference, now - recoveryAfterMs);
        if (claimed.changes !== 1) {
          database.exec('COMMIT');
          return { claimed: false, inProgress: true, booking: mapBooking(row) };
        }
        database.exec('COMMIT');
        return {
          claimed: true,
          refundCents: row.refund_cents ?? refundCents,
          booking: mapBooking(row),
        };
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        throw error;
      }
    },

    async markRefundFailed(reference) {
      database.prepare(`
        UPDATE bookings
        SET refund_status = 'failed', refund_started_at = NULL
        WHERE reference = ? AND status = 'paid' AND refund_status = 'processing'
      `).run(reference);
      return this.getBookingByReference(reference);
    },

    async completeRefund(reference, refundCents) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const row = database.prepare(`
          SELECT id, reference, event_id, tier_id, user_id, customer_name,
            quantity, price_cents, status, created_at, checked_in_at,
            refund_status, refund_cents, refund_started_at
          FROM bookings WHERE reference = ?
        `).get(reference);
        if (!row) throw new DomainError('Booking was not found.', 'NOT_FOUND');
        if (row.status === 'cancelled' && row.refund_status === 'succeeded') {
          database.exec('COMMIT');
          return mapBooking(row);
        }
        if (row.status !== 'paid' || row.refund_status !== 'processing') {
          database.exec('ROLLBACK');
          throw new DomainError('Refund is not ready to complete.', 'INVALID_STATE');
        }

        const changed = database.prepare(`
          UPDATE bookings
          SET status = 'cancelled', refund_status = 'succeeded', refund_cents = ?,
            refund_started_at = NULL, seats_released = 1, cancellation_reason = 'manual'
          WHERE reference = ? AND status = 'paid' AND refund_status = 'processing'
        `).run(refundCents, reference);
        if (changed.changes === 1) {
          const released = database.prepare(
            'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
          ).run(row.quantity, row.tier_id, row.quantity);
          if (released.changes !== 1) {
            throw new DomainError('Booking inventory is inconsistent.', 'INVALID_STATE');
          }
        }
        database.exec('COMMIT');
        return this.getBookingByReference(reference);
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        throw error;
      }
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
      database.exec('BEGIN IMMEDIATE');
      try {
        const tier = database.prepare(
          'SELECT event_id, capacity, sold FROM ticket_tiers WHERE id = ?',
        ).get(entry.tierId);
        if (!tier || tier.event_id !== entry.eventId) {
          throw new DomainError('Tier was not found.', 'NOT_FOUND');
        }
        if (tier.sold < tier.capacity) {
          throw new DomainError('The tier is not sold out.', 'NOT_SOLD_OUT');
        }
        database.prepare(
          'INSERT INTO waitlist_entries (id, event_id, tier_id, user_id, customer_name, quantity) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(newId(), entry.eventId, entry.tierId, entry.userId, entry.customerName, entry.quantity);
        database.exec('COMMIT');
        return { ...entry };
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        if (isUniqueConstraint(error)) {
          throw new DomainError('Attendee is already on the waitlist.', 'ALREADY_ON_WAITLIST');
        }
        throw error;
      }
    },

    async listWaitlistEntries(tierId) {
      return database.prepare(
        'SELECT event_id AS eventId, tier_id AS tierId, user_id AS userId, customer_name AS customerName, quantity FROM waitlist_entries WHERE tier_id = ? ORDER BY rowid',
      ).all(tierId);
    },

    async listWaitlistTierIds() {
      return database.prepare(
        'SELECT tier_id AS tierId FROM waitlist_entries GROUP BY tier_id ORDER BY MIN(rowid)',
      ).all().map((row) => row.tierId);
    },

    async createNextWaitlistOffer(eventId, tierId, expiresAt) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const tier = database.prepare(
          'SELECT event_id, capacity, sold FROM ticket_tiers WHERE id = ?',
        ).get(tierId);
        if (!tier || tier.event_id !== eventId) {
          throw new DomainError('Tier was not found.', 'NOT_FOUND');
        }
        const activeOffer = database.prepare(
          "SELECT id FROM waitlist_offers WHERE tier_id = ? AND status = 'offered'",
        ).get(tierId);
        if (activeOffer) {
          database.exec('COMMIT');
          return undefined;
        }
        const entry = database.prepare(`
          SELECT rowid AS queueRowid, event_id AS eventId, tier_id AS tierId,
            user_id AS userId, customer_name AS customerName, quantity
          FROM waitlist_entries WHERE tier_id = ? ORDER BY rowid LIMIT 1
        `).get(tierId);
        if (!entry || entry.quantity > tier.capacity - tier.sold) {
          database.exec('COMMIT');
          return undefined;
        }
        const reserved = database.prepare(
          'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity',
        ).run(entry.quantity, tierId, entry.quantity);
        if (reserved.changes !== 1) {
          database.exec('COMMIT');
          return undefined;
        }
        const offer = {
          id: newId(),
          eventId,
          tierId,
          userId: entry.userId,
          customerName: entry.customerName,
          quantity: entry.quantity,
          expiresAt,
          status: 'offered',
        };
        const removed = database.prepare(
          'DELETE FROM waitlist_entries WHERE rowid = ? AND tier_id = ?',
        ).run(entry.queueRowid, tierId);
        if (removed.changes !== 1) {
          throw new DomainError('Waitlist entry changed.', 'INVALID_STATE');
        }
        database.prepare(
          'INSERT INTO waitlist_offers (id, event_id, tier_id, user_id, customer_name, quantity, expires_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(offer.id, offer.eventId, offer.tierId, offer.userId, offer.customerName, offer.quantity, offer.expiresAt, offer.status);
        database.exec('COMMIT');
        return offer;
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        if (isUniqueConstraint(error)) return undefined;
        throw error;
      }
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
        'SELECT id, event_id AS eventId, tier_id AS tierId, user_id AS userId, customer_name AS customerName, quantity, expires_at AS expiresAt, status FROM waitlist_offers WHERE id = ?',
      ).get(offerId);
      return row ? { ...row } : undefined;
    },

    async listWaitlistOffers() {
      return database.prepare(
        'SELECT id, event_id AS eventId, tier_id AS tierId, user_id AS userId, customer_name AS customerName, quantity, expires_at AS expiresAt, status FROM waitlist_offers',
      ).all();
    },

    async listWaitlistOffersForUser(userId) {
      return database.prepare(
        'SELECT id, event_id AS eventId, tier_id AS tierId, user_id AS userId, customer_name AS customerName, quantity, expires_at AS expiresAt, status FROM waitlist_offers WHERE user_id = ?',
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

    async expireWaitlistOffer(offerId, now) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const offer = database.prepare(
          'SELECT id, tier_id, quantity FROM waitlist_offers WHERE id = ? AND status = \'offered\' AND expires_at <= ?',
        ).get(offerId, now);
        if (!offer) {
          database.exec('COMMIT');
          return false;
        }
        const changed = database.prepare(
          "UPDATE waitlist_offers SET status = 'expired' WHERE id = ? AND status = 'offered' AND expires_at <= ?",
        ).run(offerId, now);
        if (changed.changes !== 1) {
          database.exec('COMMIT');
          return false;
        }
        const released = database.prepare(
          'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
        ).run(offer.quantity, offer.tier_id, offer.quantity);
        if (released.changes !== 1) {
          throw new DomainError('Waitlist offer inventory is inconsistent.', 'INVALID_STATE');
        }
        database.exec('COMMIT');
        return true;
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        throw error;
      }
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

    async acceptWaitlistOffer(offerOrId, userId, now = Date.now()) {
      const offerId = typeof offerOrId === 'string' ? offerOrId : offerOrId.id;
      const expectedUserId = typeof offerOrId === 'string' ? userId : offerOrId.userId;
      database.exec('BEGIN IMMEDIATE');
      try {
        const offer = database.prepare(`
          SELECT id, event_id AS eventId, tier_id AS tierId, user_id AS userId,
            customer_name AS customerName, quantity, expires_at AS expiresAt, status
          FROM waitlist_offers WHERE id = ?
        `).get(offerId);
        if (!offer) throw new DomainError('Waitlist offer was not found.', 'NOT_FOUND');
        if (offer.userId !== expectedUserId) {
          throw new DomainError('You are not allowed to accept this offer.', 'FORBIDDEN');
        }
        const claimed = database.prepare(`
          UPDATE waitlist_offers
          SET status = 'accepted'
          WHERE id = ? AND user_id = ? AND status = 'offered' AND expires_at > ?
        `).run(offerId, expectedUserId, now);
        if (claimed.changes !== 1) {
          if (offer.status === 'offered' && offer.expiresAt <= now) {
            const expired = database.prepare(
              "UPDATE waitlist_offers SET status = 'expired' WHERE id = ? AND status = 'offered' AND expires_at <= ?",
            ).run(offerId, now);
            if (expired.changes === 1) {
              const released = database.prepare(
                'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?',
              ).run(offer.quantity, offer.tierId, offer.quantity);
              if (released.changes !== 1) {
                throw new DomainError('Waitlist offer inventory is inconsistent.', 'INVALID_STATE');
              }
            }
            database.exec('COMMIT');
          }
          throw expiredOfferError();
        }
        const tier = database.prepare(
          'SELECT price_cents AS priceCents FROM ticket_tiers WHERE id = ?',
        ).get(offer.tierId);
        if (!tier) throw new DomainError('Tier was not found.', 'NOT_FOUND');
        ensureUser(database, offer.userId);
        const booking = {
          id: newId(),
          reference: newReference(),
          eventId: offer.eventId,
          tierId: offer.tierId,
          userId: offer.userId,
          customerName: offer.customerName,
          quantity: offer.quantity,
          priceCents: tier.priceCents * offer.quantity,
          status: 'pending',
          createdAt: now,
        };
        database.prepare(
          'INSERT INTO bookings (id, reference, event_id, tier_id, user_id, customer_name, quantity, price_cents, status, seats_released, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(booking.id, booking.reference, booking.eventId, booking.tierId, booking.userId, booking.customerName, booking.quantity, booking.priceCents, booking.status, 0, booking.createdAt);
        database.exec('COMMIT');
        return booking;
      } catch (error) {
        try { database.exec('ROLLBACK'); } catch {}
        throw error;
      }
    },

    async close() {
      database.close();
    },
  };
}
