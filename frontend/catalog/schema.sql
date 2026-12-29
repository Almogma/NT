-- What the catalog said in the last look: one row, replaced in every round, and not used after ten minutes, by Shopify's rules.
CREATE TABLE IF NOT EXISTS state (at INTEGER NOT NULL, open TEXT NOT NULL);
-- When an address opened (1) or closed (0) in the catalog: after `before_at` and not later than `at`.
CREATE TABLE IF NOT EXISTS moves (url TEXT NOT NULL, open INTEGER NOT NULL, before_at INTEGER NOT NULL, at INTEGER NOT NULL);
-- status: 200, what refused it, or 0 for no answer.
CREATE TABLE IF NOT EXISTS rounds (at INTEGER PRIMARY KEY, asked INTEGER NOT NULL, found INTEGER NOT NULL, status INTEGER NOT NULL);
