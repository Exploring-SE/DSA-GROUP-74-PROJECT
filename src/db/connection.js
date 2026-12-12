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
  addMissingColumn(database, 'users', { name: 'email', sql: 'email TEXT' });
  addMissingColumn(database, 'users', { name: 'password_hash', sql: 'password_hash TEXT' });
  database.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email) WHERE email IS NOT NULL;');
  return database;
}
