-- The history of the grades, prices and stock. Rows are added and never deleted. See HISTORY.md.

-- How each offer is graded now. Only the trigger below writes `ranks`, so no change can be missed.
CREATE TABLE IF NOT EXISTS current (
  offer TEXT PRIMARY KEY, at TEXT NOT NULL, code TEXT NOT NULL, game TEXT NOT NULL,
  supplier TEXT, product TEXT, unit TEXT,
  state TEXT NOT NULL, -- "gone": it is in the files no more
  stage TEXT, price_minor INTEGER, currency TEXT, price_kind TEXT,
  tier TEXT, grade TEXT, score INTEGER, coverage INTEGER, credibility INTEGER,
  measure TEXT, measure_minor INTEGER, measure_currency TEXT, -- what the price was compared with: official or estimate
  gates TEXT, read_at TEXT
) WITHOUT ROWID;

-- Every grade that was given, from the pass `at` until the next row of the same offer. `code` is the version of the rules.
CREATE TABLE IF NOT EXISTS ranks (
  id INTEGER PRIMARY KEY, offer TEXT NOT NULL, at TEXT NOT NULL, code TEXT NOT NULL, game TEXT NOT NULL,
  supplier TEXT, product TEXT, unit TEXT, state TEXT NOT NULL, stage TEXT, price_minor INTEGER, currency TEXT, price_kind TEXT,
  tier TEXT, grade TEXT, score INTEGER, coverage INTEGER, credibility INTEGER,
  measure TEXT, measure_minor INTEGER, measure_currency TEXT, gates TEXT, read_at TEXT
);
CREATE INDEX IF NOT EXISTS ranks_offer ON ranks (offer, at);

-- Every change that a program read on a shop's page. `withdrawn`: the monitoring took it back later as a misreading.
CREATE TABLE IF NOT EXISTS readings (
  offer TEXT NOT NULL, at TEXT NOT NULL, state TEXT NOT NULL, price_minor INTEGER, currency TEXT, withdrawn TEXT,
  PRIMARY KEY (offer, at)
) WITHOUT ROWID;

-- Which passes were taken in, so that a gap is seen as a gap and not as a time without changes.
CREATE TABLE IF NOT EXISTS passes (at TEXT PRIMARY KEY, code TEXT NOT NULL, offers INTEGER NOT NULL) WITHOUT ROWID;

-- The last file that was read, one row. It is taken apart from here. A damaged one is refused.
CREATE TABLE IF NOT EXISTS inbox (
  id INTEGER PRIMARY KEY, file TEXT NOT NULL,
  at TEXT AS (file ->> '$.at') STORED, code TEXT AS (file ->> '$.code') STORED, offers INTEGER AS (json_array_length(file, '$.ranks')) STORED
);

CREATE TRIGGER IF NOT EXISTS graded AFTER INSERT ON current BEGIN
  INSERT INTO ranks SELECT NULL, offer, at, code, game, supplier, product, unit, state, stage, price_minor, currency, price_kind,
    tier, grade, score, coverage, credibility, measure, measure_minor, measure_currency, gates, read_at FROM current WHERE offer = new.offer;
END;
CREATE TRIGGER IF NOT EXISTS graded_again AFTER UPDATE ON current BEGIN
  INSERT INTO ranks SELECT NULL, offer, at, code, game, supplier, product, unit, state, stage, price_minor, currency, price_kind,
    tier, grade, score, coverage, credibility, measure, measure_minor, measure_currency, gates, read_at FROM current WHERE offer = new.offer;
END;
