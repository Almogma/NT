-- Naruto TCG intelligence platform: PostgreSQL schema, first migration.
-- Rule enforced throughout: nothing is stored without a source, a URL and a
-- discovery time, and nothing becomes "verified" without recorded evidence.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------- Enumerations ----------

CREATE TYPE language_code AS ENUM ('en', 'ja');  -- printed language of a product
CREATE TYPE product_kind AS ENUM
  ('booster_pack', 'booster_box', 'booster_case', 'starter_deck', 'starter_display',
   'starter_set', 'double_pack', 'premium', 'promo', 'tournament', 'accessory', 'other');
CREATE TYPE source_kind AS ENUM
  ('official_site', 'retailer', 'distributor', 'marketplace', 'discord', 'telegram',
   'reddit', 'x', 'instagram', 'facebook_page', 'youtube', 'search', 'email', 'manual');
CREATE TYPE access_method AS ENUM
  ('official_api', 'rss', 'public_page', 'bot', 'channel_follow', 'inbound_email', 'manual_entry');
CREATE TYPE verification_status AS ENUM
  ('unverified', 'corroborated', 'verified', 'disputed', 'debunked');
CREATE TYPE supplier_kind AS ENUM ('publisher', 'distributor', 'wholesaler', 'retailer', 'marketplace_seller');
CREATE TYPE supplier_status AS ENUM
  ('verified_supplier', 'trusted_candidate', 'needs_verification', 'high_risk', 'blacklisted');
CREATE TYPE pipeline_stage AS ENUM
  ('discovered', 'verified', 'contacted', 'negotiating', 'allocation_requested',
   'allocation_confirmed', 'deposit_paid', 'fully_paid', 'shipped', 'delivered');
CREATE TYPE offer_state AS ENUM ('announced', 'interest_list', 'preorder', 'in_stock', 'sold_out', 'unknown');
CREATE TYPE event_kind AS ENUM
  ('product_announced', 'preorder_open', 'preorder_deadline', 'restock', 'price_change',
   'allocation_update', 'interest_registration', 'release_date_change', 'other');
CREATE TYPE evidence_kind AS ENUM
  ('official_statement', 'retailer_page', 'supplier_document', 'user_confirmation', 'third_party_report');
CREATE TYPE channel_kind AS ENUM ('in_app', 'web_push', 'telegram', 'discord', 'email');
CREATE TYPE delivery_state AS ENUM ('queued', 'sent', 'failed', 'suppressed');
CREATE TYPE order_state AS ENUM
  ('draft', 'requested', 'confirmed', 'partially_allocated', 'allocated', 'shipped', 'received', 'cancelled');

-- ---------- Users ----------

CREATE TABLE app_user (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  display_name  text NOT NULL,
  locale        text NOT NULL DEFAULT 'he',
  timezone      text NOT NULL DEFAULT 'Asia/Jerusalem',
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------- Sources and collection ----------

CREATE TABLE source (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               text NOT NULL,
  kind               source_kind NOT NULL,
  access             access_method NOT NULL,
  base_url           text,
  connector          text NOT NULL,                       -- connector module name
  config             jsonb NOT NULL DEFAULT '{}',         -- never holds secrets
  secret_ref         text,                                -- name of the secret, not its value
  poll_interval      interval,                            -- NULL for push sources
  ai_allowed         boolean NOT NULL DEFAULT false,      -- opt-in after reading the platform's terms
  terms_url          text,
  terms_checked_at   timestamptz,
  enabled            boolean NOT NULL DEFAULT false,
  next_run_at        timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, base_url),
  CHECK (NOT enabled OR terms_checked_at IS NOT NULL)     -- no source goes live unreviewed
);
CREATE INDEX source_due_idx ON source (next_run_at) WHERE enabled;

CREATE TABLE source_run (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id      bigint NOT NULL REFERENCES source,
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  ok             boolean,
  http_status    int,
  items_seen     int NOT NULL DEFAULT 0,
  items_new      int NOT NULL DEFAULT 0,
  error          text
);
CREATE INDEX source_run_recent_idx ON source_run (source_id, started_at DESC);

-- Immutable record of what was seen, where and when.
CREATE TABLE raw_item (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id      bigint NOT NULL REFERENCES source,
  external_id    text NOT NULL,                           -- platform id, or URL when there is none
  url            text NOT NULL,
  author         text,
  published_at   timestamptz,
  discovered_at  timestamptz NOT NULL DEFAULT now(),
  lang           text,
  title          text,
  body           text,
  content_hash   bytea NOT NULL,
  expires_at     timestamptz,                             -- where a platform limits retention
  UNIQUE (source_id, external_id, content_hash)
);
CREATE INDEX raw_item_hash_idx ON raw_item (content_hash);
CREATE INDEX raw_item_discovered_idx ON raw_item (discovered_at DESC);

CREATE TABLE extraction (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  raw_item_id    bigint NOT NULL REFERENCES raw_item ON DELETE CASCADE,
  method         text NOT NULL CHECK (method IN ('rules', 'llm', 'human')),
  model          text,
  schema_version int NOT NULL,
  relevant       boolean NOT NULL,
  payload        jsonb NOT NULL,                          -- fields, each with its supporting quote
  translation_he text,
  translation_en text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((method = 'llm') = (model IS NOT NULL))
);
CREATE INDEX extraction_item_idx ON extraction (raw_item_id);

-- ---------- Catalog ----------

CREATE TABLE product (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code           text,                                    -- NT-01; NULL where Bandai prints none
  language       language_code NOT NULL,
  kind           product_kind NOT NULL,
  name           text NOT NULL,
  name_he        text,
  contains_id    bigint REFERENCES product,               -- box -> pack, case -> box
  contains_qty   int CHECK (contains_qty > 0),
  barcode        text,
  announced_on   date,
  release_date   date,
  msrp_minor     bigint CHECK (msrp_minor >= 0),
  msrp_currency  char(3),
  image_url      text,
  source_url     text NOT NULL,
  discovered_at  timestamptz NOT NULL DEFAULT now(),
  status         verification_status NOT NULL DEFAULT 'unverified',
  UNIQUE NULLS NOT DISTINCT (code, language, kind, name),
  CHECK ((contains_id IS NULL) = (contains_qty IS NULL)),
  CHECK ((msrp_minor IS NULL) = (msrp_currency IS NULL))
);

CREATE TABLE product_alias (
  product_id     bigint NOT NULL REFERENCES product ON DELETE CASCADE,
  alias          text NOT NULL,
  PRIMARY KEY (product_id, alias)
);
CREATE INDEX product_alias_trgm_idx ON product_alias USING gin (alias gin_trgm_ops);

-- ---------- Suppliers ----------

CREATE TABLE supplier (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               text NOT NULL,
  kind               supplier_kind NOT NULL,
  country            char(2),
  website            text,
  ships_to_israel    boolean,                             -- NULL means unknown, never "no"
  paypal_goods       boolean,
  bulk_available     boolean,
  requires_tcg_plus  boolean,
  naruto_listed      boolean NOT NULL DEFAULT false,      -- has listed the new game, not just other Bandai games
  min_order_note     text,
  max_allocation_note text,
  registration_id    text,                                -- public business registration, when published
  risk_status        supplier_status NOT NULL DEFAULT 'needs_verification',
  risk_status_manual boolean NOT NULL DEFAULT false,      -- a manual override survives rescoring
  stage              pipeline_stage NOT NULL DEFAULT 'discovered',
  score              numeric(5,2) CHECK (score BETWEEN 0 AND 100),
  score_breakdown    jsonb,
  scored_at          timestamptz,
  source_url         text NOT NULL,
  discovered_at      timestamptz NOT NULL DEFAULT now(),
  status             verification_status NOT NULL DEFAULT 'unverified',
  notes              text,
  UNIQUE NULLS NOT DISTINCT (name, country)
);

CREATE TABLE supplier_contact (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id  bigint NOT NULL REFERENCES supplier ON DELETE CASCADE,
  person       text,
  channel      text NOT NULL,                             -- email, phone, whatsapp, form...
  value        text NOT NULL,
  source_url   text NOT NULL,
  UNIQUE (supplier_id, channel, value)
);

CREATE TABLE supplier_review (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id   bigint NOT NULL REFERENCES supplier ON DELETE CASCADE,
  platform      text NOT NULL,
  rating        numeric(3,2),
  review_count  int,
  url           text NOT NULL,
  observed_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE risk_signal (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id   bigint REFERENCES supplier ON DELETE CASCADE,
  offer_id      bigint,                                   -- FK added below
  rule          text NOT NULL,                            -- e.g. delivery_before_release
  severity      smallint NOT NULL CHECK (severity BETWEEN 1 AND 5),
  explanation   text NOT NULL,
  source_url    text NOT NULL,
  detected_at   timestamptz NOT NULL DEFAULT now(),
  dismissed_at  timestamptz,
  CHECK (supplier_id IS NOT NULL OR offer_id IS NOT NULL)
);

-- ---------- Offers, prices, opportunities ----------

CREATE TABLE offer (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id    bigint NOT NULL REFERENCES supplier,
  product_id     bigint NOT NULL REFERENCES product,
  source_id      bigint NOT NULL REFERENCES source,
  url            text NOT NULL,
  discovered_at  timestamptz NOT NULL DEFAULT now(),
  status         verification_status NOT NULL DEFAULT 'unverified',
  UNIQUE (supplier_id, product_id, url)
);
ALTER TABLE risk_signal ADD FOREIGN KEY (offer_id) REFERENCES offer ON DELETE CASCADE;
CREATE INDEX offer_product_idx ON offer (product_id);

-- Append-only price and availability history. Current state = latest row.
CREATE TABLE offer_observation (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id          bigint NOT NULL REFERENCES offer ON DELETE CASCADE,
  raw_item_id       bigint REFERENCES raw_item,
  observed_at       timestamptz NOT NULL DEFAULT now(),
  state             offer_state NOT NULL,
  price_minor       bigint CHECK (price_minor > 0),       -- NULL when no price is shown; 0 is a placeholder
  currency          char(3),
  tax_included      boolean,
  deposit_minor     bigint CHECK (deposit_minor >= 0),
  quantity          int CHECK (quantity >= 0),
  max_per_customer  int CHECK (max_per_customer > 0),
  order_deadline    timestamptz,
  ship_estimate     date,
  CHECK ((price_minor IS NULL) = (currency IS NULL))
);
CREATE INDEX offer_observation_latest_idx ON offer_observation (offer_id, observed_at DESC);

CREATE VIEW offer_current AS
SELECT DISTINCT ON (offer_id) *
FROM offer_observation
ORDER BY offer_id, observed_at DESC, id DESC;

-- Something worth knowing about. Duplicates from several sources join one row.
CREATE TABLE opportunity (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind           event_kind NOT NULL,
  title          text NOT NULL,
  summary_he     text,
  product_id     bigint REFERENCES product,
  supplier_id    bigint REFERENCES supplier,
  offer_id       bigint REFERENCES offer,
  dedupe_key     text NOT NULL UNIQUE,
  source_url     text NOT NULL,                           -- the original, first-seen source
  discovered_at  timestamptz NOT NULL DEFAULT now(),
  deadline_at    timestamptz,
  priority       smallint NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
  status         verification_status NOT NULL DEFAULT 'unverified',
  closed_at      timestamptz
);
CREATE INDEX opportunity_feed_idx ON opportunity (discovered_at DESC) WHERE closed_at IS NULL;
CREATE INDEX opportunity_deadline_idx ON opportunity (deadline_at) WHERE closed_at IS NULL;

-- One person's view of an opportunity, kept apart from the facts.
CREATE TABLE opportunity_mark (
  user_id         bigint NOT NULL REFERENCES app_user ON DELETE CASCADE,
  opportunity_id  bigint NOT NULL REFERENCES opportunity ON DELETE CASCADE,
  mark            text NOT NULL CHECK (mark IN ('saved', 'ignored', 'contacted', 'purchased')),
  note            text,
  marked_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, opportunity_id, mark)
);

CREATE TABLE opportunity_item (
  opportunity_id  bigint NOT NULL REFERENCES opportunity ON DELETE CASCADE,
  raw_item_id     bigint NOT NULL REFERENCES raw_item,
  PRIMARY KEY (opportunity_id, raw_item_id)
);

-- ---------- Evidence: the only path to "verified" ----------

CREATE TABLE evidence (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id      bigint REFERENCES product ON DELETE CASCADE,
  supplier_id     bigint REFERENCES supplier ON DELETE CASCADE,
  offer_id        bigint REFERENCES offer ON DELETE CASCADE,
  opportunity_id  bigint REFERENCES opportunity ON DELETE CASCADE,
  kind            evidence_kind NOT NULL,
  url             text NOT NULL,
  quote           text,
  supports        boolean NOT NULL DEFAULT true,
  recorded_by     bigint REFERENCES app_user,             -- NULL when recorded by a worker
  recorded_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(product_id, supplier_id, offer_id, opportunity_id) = 1)
);
CREATE INDEX evidence_product_idx ON evidence (product_id);
CREATE INDEX evidence_supplier_idx ON evidence (supplier_id);
CREATE INDEX evidence_offer_idx ON evidence (offer_id);
CREATE INDEX evidence_opportunity_idx ON evidence (opportunity_id);

CREATE FUNCTION require_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE found_it boolean;
BEGIN
  EXECUTE format(
    'SELECT EXISTS (SELECT 1 FROM %I t JOIN evidence e ON e.%I = t.id
       WHERE t.id = $1 AND e.supports
         AND e.kind IN (''official_statement'', ''supplier_document'', ''user_confirmation''))
     OR NOT EXISTS (SELECT 1 FROM %I WHERE id = $1 AND status = ''verified'')',
    TG_TABLE_NAME, TG_TABLE_NAME || '_id', TG_TABLE_NAME)
  INTO found_it USING NEW.id;
  IF NOT found_it THEN
    RAISE EXCEPTION '% % cannot be verified without primary evidence', TG_TABLE_NAME, NEW.id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;

-- Deferred, so a row and its evidence can be written in one transaction.
CREATE CONSTRAINT TRIGGER product_verified AFTER INSERT OR UPDATE OF status ON product
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_evidence();
CREATE CONSTRAINT TRIGGER supplier_verified AFTER INSERT OR UPDATE OF status ON supplier
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_evidence();
CREATE CONSTRAINT TRIGGER offer_verified AFTER INSERT OR UPDATE OF status ON offer
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_evidence();
CREATE CONSTRAINT TRIGGER opportunity_verified AFTER INSERT OR UPDATE OF status ON opportunity
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_evidence();

-- ---------- Money ----------

CREATE TABLE fx_rate (
  currency    char(3) NOT NULL,
  rate_date   date NOT NULL,
  ils_per_unit numeric(18,8) NOT NULL CHECK (ils_per_unit > 0),
  provider    text NOT NULL,
  PRIMARY KEY (currency, rate_date)
);

CREATE TABLE tax_rule (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_type     text NOT NULL CHECK (import_type IN ('personal', 'commercial')),
  valid_from      date NOT NULL,
  valid_to        date,
  min_usd         numeric(12,2) NOT NULL DEFAULT 0,
  max_usd         numeric(12,2),
  vat_rate        numeric(5,4) NOT NULL,
  duty_rate       numeric(5,4),                           -- NULL means unknown: shown, not assumed zero
  source_url      text NOT NULL,
  checked_at      timestamptz NOT NULL
);

CREATE TABLE landed_cost (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_observation_id bigint NOT NULL REFERENCES offer_observation ON DELETE CASCADE,
  quantity            int NOT NULL CHECK (quantity > 0),
  import_type         text NOT NULL CHECK (import_type IN ('personal', 'commercial')),
  goods_ils           numeric(14,2) NOT NULL,
  shipping_ils        numeric(14,2),
  payment_fee_ils     numeric(14,2),
  duty_ils            numeric(14,2),
  vat_ils             numeric(14,2),
  total_ils           numeric(14,2),                      -- NULL while any part is unknown
  assumptions         jsonb NOT NULL,
  computed_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (total_ils IS NULL
         OR num_nulls(shipping_ils, payment_fee_ils, duty_ils, vat_ils) = 0)
);

-- ---------- Alerts ----------

CREATE TABLE alert_rule (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           bigint NOT NULL REFERENCES app_user ON DELETE CASCADE,
  name              text NOT NULL,
  kinds             event_kind[],                         -- NULL in any filter means "any"
  product_ids       bigint[],
  product_kinds     product_kind[],
  languages         language_code[],
  countries         char(2)[],
  max_price_ils     numeric(14,2),
  min_supplier_score numeric(5,2),
  min_quantity      int,
  min_status        verification_status,
  channels          channel_kind[] NOT NULL,
  quiet_from        time,
  quiet_to          time,
  urgent_overrides_quiet boolean NOT NULL DEFAULT true,
  enabled           boolean NOT NULL DEFAULT true
);

CREATE TABLE notification_target (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES app_user ON DELETE CASCADE,
  channel     channel_kind NOT NULL,
  address     jsonb NOT NULL,                             -- push subscription, chat id, webhook secret name
  disabled_at timestamptz,
  UNIQUE (user_id, channel, address)
);

CREATE TABLE notification (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  opportunity_id  bigint NOT NULL REFERENCES opportunity ON DELETE CASCADE,
  target_id       bigint NOT NULL REFERENCES notification_target ON DELETE CASCADE,
  alert_rule_id   bigint REFERENCES alert_rule ON DELETE SET NULL,
  revision        int NOT NULL DEFAULT 1,                 -- raised only on a material change
  state           delivery_state NOT NULL DEFAULT 'queued',
  attempts        int NOT NULL DEFAULT 0,
  last_error      text,
  queued_at       timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz,
  read_at         timestamptz,
  UNIQUE (opportunity_id, target_id, revision)            -- one alert per event, whatever rules match
);
CREATE INDEX notification_queue_idx ON notification (queued_at) WHERE state = 'queued';

CREATE TABLE watchlist_item (
  user_id     bigint NOT NULL REFERENCES app_user ON DELETE CASCADE,
  product_id  bigint REFERENCES product ON DELETE CASCADE,
  supplier_id bigint REFERENCES supplier ON DELETE CASCADE,
  added_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(product_id, supplier_id) = 1),
  UNIQUE NULLS NOT DISTINCT (user_id, product_id, supplier_id)
);

-- ---------- Supplier relationships ----------

CREATE TABLE interaction (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id   bigint NOT NULL REFERENCES supplier,
  direction     text NOT NULL CHECK (direction IN ('outbound', 'inbound', 'note')),
  channel       text NOT NULL,
  subject       text,
  body          text NOT NULL,
  is_draft      boolean NOT NULL DEFAULT false,           -- generated outreach waits for approval
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  follow_up_on  date,
  answered_at   timestamptz
);
CREATE INDEX interaction_followup_idx ON interaction (follow_up_on) WHERE answered_at IS NULL;

CREATE TABLE purchase_order (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id    bigint NOT NULL REFERENCES supplier,
  state          order_state NOT NULL DEFAULT 'draft',
  currency       char(3) NOT NULL,
  agreement_url  text,
  expected_on    date,
  created_at     timestamptz NOT NULL DEFAULT now(),
  tracking_number text,
  shipping_minor bigint CHECK (shipping_minor >= 0),
  notes          text
);

CREATE TABLE purchase_order_line (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  purchase_order_id bigint NOT NULL REFERENCES purchase_order ON DELETE CASCADE,
  product_id        bigint NOT NULL REFERENCES product,
  qty_requested     int NOT NULL CHECK (qty_requested > 0),
  qty_promised      int CHECK (qty_promised >= 0),
  qty_received      int NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  unit_price_minor  bigint NOT NULL CHECK (unit_price_minor >= 0),
  UNIQUE (purchase_order_id, product_id)
);

CREATE TABLE payment (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  purchase_order_id  bigint NOT NULL REFERENCES purchase_order,
  kind               text NOT NULL CHECK (kind IN ('deposit', 'balance', 'refund')),
  method             text NOT NULL,
  amount_minor       bigint NOT NULL CHECK (amount_minor > 0),
  due_on             date,
  paid_at            timestamptz,
  protection_ends_on date,                                -- last day a dispute can be opened
  reference          text
);

CREATE VIEW purchase_order_balance AS
SELECT po.id AS purchase_order_id, po.supplier_id, po.currency,
       coalesce(l.total, 0) AS total_minor,
       coalesce(p.paid, 0)  AS paid_minor,
       coalesce(l.total, 0) - coalesce(p.paid, 0) AS outstanding_minor
FROM purchase_order po
LEFT JOIN (SELECT purchase_order_id, sum(coalesce(qty_promised, qty_requested) * unit_price_minor) AS total
           FROM purchase_order_line GROUP BY 1) l ON l.purchase_order_id = po.id
LEFT JOIN (SELECT purchase_order_id,
                  sum(CASE kind WHEN 'refund' THEN -amount_minor ELSE amount_minor END) AS paid
           FROM payment WHERE paid_at IS NOT NULL GROUP BY 1) p ON p.purchase_order_id = po.id;

-- Invoices, screenshots and agreements. The file itself lives in private storage.
CREATE TABLE attachment (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id        bigint REFERENCES supplier ON DELETE CASCADE,
  purchase_order_id  bigint REFERENCES purchase_order ON DELETE CASCADE,
  storage_key        text NOT NULL UNIQUE,
  media_type         text NOT NULL,
  sha256             bytea NOT NULL,
  uploaded_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(supplier_id, purchase_order_id) >= 1)
);

-- ---------- Audit ----------

CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor      text NOT NULL,
  action     text NOT NULL,
  entity     text NOT NULL,
  entity_id  bigint,
  detail     jsonb,
  at         timestamptz NOT NULL DEFAULT now()
);
