-- What the catalog said in the last look: one row, replaced in every round, and not used after ten minutes, by Shopify's rules.
CREATE TABLE IF NOT EXISTS state (at INTEGER NOT NULL, open TEXT NOT NULL);
-- When the catalog's answer for an address changed: after `before_at` and not later than `at`. Not what it changed to. Gone after three days.
CREATE TABLE IF NOT EXISTS moves (url TEXT NOT NULL, before_at INTEGER NOT NULL, at INTEGER NOT NULL);
-- status: 200, what refused it, or 0 for no answer.
CREATE TABLE IF NOT EXISTS rounds (at INTEGER PRIMARY KEY, asked INTEGER NOT NULL, found INTEGER NOT NULL, status INTEGER NOT NULL);
