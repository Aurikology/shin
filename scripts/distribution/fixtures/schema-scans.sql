CREATE TABLE scan (
  id             INTEGER PRIMARY KEY,
  device_id      TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('barcode', 'text', 'photo')),
  query_text     TEXT,
  resolved_code  TEXT,
  resolved_label TEXT,
  confidence     REAL,
  source         TEXT,
  outcome        TEXT NOT NULL CHECK (outcome IN ('answered', 'refused', 'corrected')),
  failure_class  TEXT,
  corrected_code TEXT,
  scanned_at     TEXT NOT NULL,
  -- The five-kind verdict at scan time, or NULL. See the note below the DDL.
  category       TEXT
, photo_path TEXT, model_json TEXT, typed_price_cents INTEGER, verdict_tier TEXT, verdict_confidence TEXT, verdict_sellers INTEGER, app_version TEXT, platform TEXT, latency_ms INTEGER, model_cost_cents REAL, cell TEXT, store_id TEXT, store_name TEXT, user_id TEXT, exact_lat REAL, exact_lon REAL, exact_accuracy REAL, exact_at TEXT, grounded_json TEXT, grounded_at TEXT, grounded_shown INTEGER, grounded_cost_cents REAL, grounded_model TEXT, grounded_queries INTEGER, verdict_zone TEXT, verdict_thresholds_json TEXT, over_cap INTEGER NOT NULL DEFAULT 0, is_demo INTEGER NOT NULL DEFAULT 0, enriched_price_cents INTEGER, enriched_verdict_zone TEXT, enriched_checked_at TEXT, enriched_updated_at TEXT, scan_category TEXT, answer_path TEXT, range_source TEXT, range_basis TEXT, range_miss_reason TEXT, match_lines INTEGER, match_candidates INTEGER, match_price_read INTEGER, estimate_basis TEXT, estimate_confidence TEXT, estimate_zone TEXT, estimate_centre_cents INTEGER, estimate_sigma_log REAL, shopper_call TEXT CHECK (shopper_call IN ('great', 'good', 'reasonable', 'bad')), shopper_call_at TEXT, shopper_call_before_verdict INTEGER, consent_photos INTEGER, consent_location INTEGER, country TEXT, currency TEXT, estimate_cross_border TEXT) STRICT;
CREATE INDEX scan_device_week ON scan(device_id, outcome, scanned_at);
CREATE INDEX scan_device_recent ON scan(device_id, id DESC);
CREATE INDEX scan_device_code ON scan(device_id, resolved_code, id DESC);
CREATE INDEX scan_grounded_age ON scan(grounded_shown, grounded_at);
CREATE TABLE event (
          id         INTEGER PRIMARY KEY,
          device_id  TEXT NOT NULL,
          type       TEXT NOT NULL,
          payload    TEXT,
          created_at TEXT NOT NULL
        , user_id TEXT) STRICT;
CREATE INDEX event_created ON event(created_at);
CREATE INDEX event_device ON event(device_id, id DESC);
CREATE TABLE consent (
          device_id  TEXT PRIMARY KEY,
          photos     INTEGER NOT NULL CHECK (photos IN (0, 1)),
          location   INTEGER NOT NULL CHECK (location IN (0, 1)),
          updated_at TEXT NOT NULL
        , user_id TEXT, improve INTEGER CHECK (improve IN (0, 1)), improve_at TEXT, ai_text INTEGER CHECK (ai_text IN (0, 1)), ai_text_at TEXT) STRICT;
CREATE TABLE scan_rating (
          scan_id   INTEGER PRIMARY KEY,
          device_id TEXT NOT NULL,
          rating    TEXT NOT NULL CHECK (rating IN ('up', 'down')),
          reason    TEXT,
          rated_at  TEXT NOT NULL
        , user_id TEXT) STRICT;
CREATE INDEX scan_rating_device ON scan_rating(device_id, rated_at);
CREATE TABLE plus_seen (
  device_id TEXT PRIMARY KEY,
  seen_at   TEXT NOT NULL
);
