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

db.exec(`
CREATE TABLE IF NOT EXISTS guest_profiles (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), display_name TEXT NOT NULL, round_id INTEGER NOT NULL REFERENCES tasting_rounds(id)
);
CREATE TABLE IF NOT EXISTS matchups (
 id INTEGER PRIMARY KEY, round_id INTEGER NOT NULL REFERENCES tasting_rounds(id),
 a INTEGER NOT NULL REFERENCES bourbons(id), b INTEGER NOT NULL REFERENCES bourbons(id),
 UNIQUE(round_id,a,b), CHECK(a<b)
);
CREATE TABLE IF NOT EXISTS votes (
 matchup_id INTEGER NOT NULL REFERENCES matchups(id), user_id INTEGER NOT NULL REFERENCES users(id),
 choice TEXT NOT NULL CHECK(choice IN ('A','B','tie')), submitted_at INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(matchup_id,user_id)
);
`);
const cols=db.prepare('PRAGMA table_info(tasting_rounds)').all().map(c=>c.name);
for(const [name,definition] of Object.entries({host_id:'INTEGER REFERENCES users(id)',host_tastes:'INTEGER NOT NULL DEFAULT 1 CHECK(host_tastes IN (0,1))',member_limit:'INTEGER NOT NULL DEFAULT 4 CHECK(member_limit BETWEEN 0 AND 4)',guest_limit:'INTEGER NOT NULL DEFAULT 8 CHECK(guest_limit BETWEEN 0 AND 8)'})){
 if(!cols.includes(name))db.exec('ALTER TABLE tasting_rounds ADD COLUMN '+name+' '+definition);
}
db.exec(`
CREATE TABLE IF NOT EXISTS attendance(round_id INTEGER NOT NULL REFERENCES tasting_rounds(id),user_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL CHECK(kind IN ('member','guest')),PRIMARY KEY(round_id,user_id));
CREATE TABLE IF NOT EXISTS guest_hosts(user_id INTEGER PRIMARY KEY REFERENCES users(id),display_name TEXT NOT NULL);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS tournaments(round_id INTEGER PRIMARY KEY REFERENCES tasting_rounds(id),stage INTEGER NOT NULL DEFAULT 1,champion_id INTEGER REFERENCES bourbons(id));
CREATE TABLE IF NOT EXISTS bracket_games(round_id INTEGER NOT NULL REFERENCES tournaments(round_id),stage INTEGER NOT NULL,slot INTEGER NOT NULL,a INTEGER NOT NULL REFERENCES bourbons(id),b INTEGER REFERENCES bourbons(id),matchup_id INTEGER UNIQUE REFERENCES matchups(id),winner_id INTEGER REFERENCES bourbons(id),PRIMARY KEY(round_id,stage,slot));
`);
db.exec(`
CREATE TRIGGER IF NOT EXISTS attendance_limit BEFORE INSERT ON attendance
WHEN NOT EXISTS(SELECT 1 FROM attendance WHERE round_id=NEW.round_id AND user_id=NEW.user_id)
AND (SELECT COUNT(*) FROM attendance WHERE round_id=NEW.round_id AND kind=NEW.kind)>=
(SELECT CASE NEW.kind WHEN 'member' THEN member_limit ELSE guest_limit END FROM tasting_rounds WHERE id=NEW.round_id)
BEGIN SELECT RAISE(ABORT,'Attendance capacity exceeded'); END;
`);
module.exports = db;
