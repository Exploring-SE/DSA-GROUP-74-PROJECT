import { createDatabaseConnection } from '../src/db/connection.js';
import { hashPassword } from '../src/lib/password.js';

const database = createDatabaseConnection();

try {
  const insertUser = database.prepare(
    'INSERT OR IGNORE INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)'
  );
  const insertEvent = database.prepare(
    'INSERT OR IGNORE INTO events (id, organizer_id, title, city, venue, date, published) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertTier = database.prepare(
    'INSERT OR IGNORE INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const updateCredentials = database.prepare(
    'UPDATE users SET email = ?, password_hash = ? WHERE id = ?',
  );

  const organizerPassword = process.env.SEED_ORGANIZER_PASSWORD;
  const staffPassword = process.env.SEED_STAFF_PASSWORD;
  if (organizerPassword) {
    const organizerHash = await hashPassword(organizerPassword);
    insertUser.run('seed-organizer', 'organizer@example.com', organizerHash, 'organizer');
    updateCredentials.run('organizer@example.com', organizerHash, 'seed-organizer');
  } else {
    insertUser.run('seed-organizer', null, null, 'organizer');
  }
  if (staffPassword) {
    const staffHash = await hashPassword(staffPassword);
    insertUser.run('seed-staff', 'staff@example.com', staffHash, 'staff');
    updateCredentials.run('staff@example.com', staffHash, 'seed-staff');
  }
  insertUser.run('seed-attendee', null, null, 'attendee');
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
