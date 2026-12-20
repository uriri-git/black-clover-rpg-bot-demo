
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const dbPath = process.env.DB_PATH || "./black_clover_rpg.db";

mkdirSync(dirname(resolve(dbPath)), { recursive: true });

const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  jid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  yuls INTEGER NOT NULL DEFAULT 0,
  dracmas INTEGER NOT NULL DEFAULT 0,
  exp INTEGER NOT NULL DEFAULT 0,
  last_attempt_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  theme TEXT NOT NULL,
  answer TEXT NOT NULL,
  hint TEXT NOT NULL,
  riddle TEXT NOT NULL,
  riddle_answer TEXT NOT NULL,
  organizer_jid TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  winner_jid TEXT,
  riddle_winner_jid TEXT,
  created_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  weekend_yuls INTEGER NOT NULL DEFAULT 0,
  weekend_dracmas INTEGER NOT NULL DEFAULT 0,
  weekend_exp INTEGER NOT NULL DEFAULT 0,
  weekend_card TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  jid TEXT NOT NULL,
  attempted_at INTEGER NOT NULL,
  answer TEXT NOT NULL,
  FOREIGN KEY(event_id) REFERENCES events(id)
);

CREATE TABLE IF NOT EXISTS team_bank (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  yuls INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily_bank_credits (
  event_date TEXT PRIMARY KEY,
  amount INTEGER NOT NULL DEFAULT 100
);

INSERT OR IGNORE INTO team_bank (id, yuls) VALUES (1, 0);
`);

export default db;
