-- Waypoint reusable venue directory. Additive only: no backfill or event edits.
CREATE TABLE wpu_venues (
  id TEXT PRIMARY KEY,
  organisation_id TEXT NOT NULL REFERENCES wpu_organisations(id),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
  local_name TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL CHECK(length(trim(country)) BETWEEN 1 AND 80),
  city TEXT NOT NULL CHECK(length(trim(city)) BETWEEN 1 AND 80),
  timezone TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  identity_key TEXT NOT NULL,
  search_key TEXT NOT NULL,
  courts_json TEXT NOT NULL CHECK(json_valid(courts_json) AND json_type(courts_json)='array'),
  created_by TEXT NOT NULL REFERENCES wpu_accounts(id),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(organisation_id,identity_key)
);
CREATE INDEX idx_wpu_venues_org_created ON wpu_venues(organisation_id,created_at DESC,id);
