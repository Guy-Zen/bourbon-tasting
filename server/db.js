const Database = require('better-sqlite3');
const path = require('path');

const fs = require('fs');
if (process.env.NODE_ENV === 'production' && !process.env.DB_PATH) {
  throw new Error('Set DB_PATH to a persistent Railway volume before starting V2');
}
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'bourbon.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('organizer', 'taster'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS tasting_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'setup' CHECK(status IN ('setup', 'active', 'revealed')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS bourbons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL,
    real_name TEXT NOT NULL,
    anonymous_label TEXT NOT NULL,
    FOREIGN KEY (round_id) REFERENCES tasting_rounds(id)
  );

  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bourbon_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 10),
    notes TEXT,
    submitted_at INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE(bourbon_id, user_id),
    FOREIGN KEY (bourbon_id) REFERENCES bourbons(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

module.exports = db;
