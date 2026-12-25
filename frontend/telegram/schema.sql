-- The bot's own memory, in Cloudflare D1. It is private: what the owner chose, saved and muted, and what was sent.
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS marks (kind TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id));
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  at TEXT NOT NULL,
  category TEXT NOT NULL,
  json TEXT NOT NULL,
  status TEXT NOT NULL, -- new, later, sending, retry, sent, edited, skipped, dead, old
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  message_id INTEGER,
  alone INTEGER NOT NULL DEFAULT 0, -- the message is about this event only, so it may be rewritten
  sent_at INTEGER,
  note TEXT
);
-- Shops' mails that were told of: the mail's id and the time, and nothing of the mail itself.
CREATE TABLE IF NOT EXISTS mails (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS events_waiting ON events (status, next_at);
CREATE INDEX IF NOT EXISTS events_key ON events (key, sent_at);
CREATE INDEX IF NOT EXISTS events_at ON events (at);
