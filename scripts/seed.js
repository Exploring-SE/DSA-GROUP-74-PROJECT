import { createDatabaseConnection } from '../src/db/connection.js';

const database = createDatabaseConnection();

try {
  const insertUser = database.prepare(
    'INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)'
  );
  const insertEvent = database.prepare(
    'INSERT OR IGNORE INTO events (id, organizer_id, title, city, venue, date, published) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertTier = database.prepare(
    'INSERT OR IGNORE INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
  );

  insertUser.run('seed-organizer', 'organizer');
  insertUser.run('seed-attendee', 'attendee');
  insertEvent.run(
    'seed-event-1',
    'seed-organizer',
    'Build 5 Sample Event',
    'Lagos',
    'Main Hall',
    '2026-12-31',
    1
  );
  insertTier.run('seed-tier-general', 'seed-event-1', 'General', 5000, 100, 0);

  console.log('Seed data is ready.');
} finally {
  database.close();
}
