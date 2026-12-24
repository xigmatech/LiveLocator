const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
const file = process.env.DB_FILE || path.join(dataDir, 'livelocator.db');
if (!process.env.DB_FILE) fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(file);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  sharing_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- requester asks to see target's location; target must accept
CREATE TABLE IF NOT EXISTS connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | accepted
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (requester_id, target_id)
);
CREATE TABLE IF NOT EXISTS locations (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  lat REAL NOT NULL, lng REAL NOT NULL,
  accuracy REAL, speed REAL, battery REAL,
  updated_at INTEGER NOT NULL
);
`);
module.exports = db;
