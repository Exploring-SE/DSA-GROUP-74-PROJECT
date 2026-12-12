import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATABASE_PATH = fileURLToPath(new URL('../../data/ticketing.sqlite', import.meta.url));
const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

function addMissingColumn(database, tableName, columnDefinition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!columns.some((column) => column.name === columnDefinition.name)) {
    database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnDefinition.sql}`);
  }
}

export function createDatabaseConnection(databasePath = DEFAULT_DATABASE_PATH) {
  mkdirSync(path.dirname(databasePath), { recursive: true });

  const database = new DatabaseSync(databasePath);
  database.exec('PRAGMA foreign_keys = ON;');
  database.exec('PRAGMA busy_timeout = 5000;');
  database.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  addMissingColumn(database, 'events', {
    name: 'organizer_id',
    sql: 'organizer_id TEXT REFERENCES users(id)',
  });
  addMissingColumn(database, 'bookings', {
    name: 'user_id',
    sql: 'user_id TEXT REFERENCES users(id)',
  });
  addMissingColumn(database, 'bookings', {
    name: 'seats_released',
    sql: 'seats_released INTEGER NOT NULL DEFAULT 0 CHECK (seats_released IN (0, 1))',
  });
  addMissingColumn(database, 'bookings', {
    name: 'created_at',
    sql: 'created_at INTEGER',
  });
  addMissingColumn(database, 'bookings', {
    name: 'checked_in_at',
    sql: 'checked_in_at TEXT',
  });
  addMissingColumn(database, 'bookings', {
    name: 'refund_status',
    sql: "refund_status TEXT NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'processing', 'failed', 'succeeded'))",
  });
  addMissingColumn(database, 'bookings', {
    name: 'refund_cents',
    sql: 'refund_cents INTEGER',
  });
  addMissingColumn(database, 'bookings', {
    name: 'refund_started_at',
    sql: 'refund_started_at INTEGER',
  });
  addMissingColumn(database, 'bookings', {
    name: 'cancellation_reason',
    sql: "cancellation_reason TEXT CHECK (cancellation_reason IS NULL OR cancellation_reason IN ('manual', 'expired'))",
  });
  addMissingColumn(database, 'users', { name: 'email', sql: 'email TEXT' });
  addMissingColumn(database, 'users', { name: 'password_hash', sql: 'password_hash TEXT' });
  database.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email) WHERE email IS NOT NULL;');

  // Older Build 8 databases could contain duplicate queue entries or more
  // than one active offer for a tier. Keep the oldest record and release the
  // extra active holds before adding the constraints used by new writes.
  database.exec('BEGIN IMMEDIATE');
  try {
    database.exec(`
      DELETE FROM waitlist_entries
      WHERE rowid NOT IN (
        SELECT MIN(rowid)
        FROM waitlist_entries
        GROUP BY tier_id, user_id
      )
    `);
    const duplicateOffers = database.prepare(`
      SELECT tier_id, quantity
      FROM waitlist_offers
      WHERE status = 'offered'
        AND rowid NOT IN (
          SELECT MIN(rowid)
          FROM waitlist_offers
          WHERE status = 'offered'
          GROUP BY tier_id
        )
    `).all();
    for (const offer of duplicateOffers) {
      database.prepare(
        "UPDATE ticket_tiers SET sold = MAX(0, sold - ?) WHERE id = ?",
      ).run(offer.quantity, offer.tier_id);
    }
    database.exec(`
      UPDATE waitlist_offers
      SET status = 'expired'
      WHERE status = 'offered'
        AND rowid NOT IN (
          SELECT MIN(rowid)
          FROM waitlist_offers
          WHERE status = 'offered'
          GROUP BY tier_id
        )
    `);
    database.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS waitlist_entry_user_unique ON waitlist_entries(tier_id, user_id);',
    );
    database.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS waitlist_active_offer_tier_unique ON waitlist_offers(tier_id) WHERE status = 'offered';",
    );
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
  return database;
}
