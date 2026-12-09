-- Additive pilot. No accounts, Passport profiles or production rosters are created by this migration.
CREATE TABLE IF NOT EXISTS wpu_event_external_rosters (
  event_id TEXT NOT NULL REFERENCES wpu_studio_events(id),
  division_id TEXT NOT NULL,
  event_revision INTEGER NOT NULL,
  receipt TEXT NOT NULL,
  entries_json TEXT NOT NULL CHECK(json_valid(entries_json) AND json_type(entries_json)='array'),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  imported_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(event_id,division_id)
);
-- The closed registration is created in the same statement and cannot exist without the roster.
-- closes_at=0 is reserved for external rosters; no WPU entry or checkout is ever opened.
CREATE TRIGGER IF NOT EXISTS wpu_external_roster_attach AFTER INSERT ON wpu_event_external_rosters
BEGIN
  INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone,paused)
  SELECT e.id,NEW.division_id,json_extract(d.value,'$.name'),json_extract(d.value,'$.kind'),json_extract(d.value,'$.capacity'),
    0,0,'SGD','','',json(d.value),json_extract(e.published_json,'$.programme.date'),json_extract(e.published_json,'$.programme.venue'),
    json_extract(e.published_json,'$.programme.timezone'),1
  FROM wpu_studio_events e JOIN json_each(e.published_json,'$.programme.divisions') d
  WHERE e.id=NEW.event_id AND e.revision=NEW.event_revision AND e.revision=e.published_revision AND json_extract(d.value,'$.id')=NEW.division_id;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'published division changed') END;
END;
CREATE TRIGGER IF NOT EXISTS wpu_external_roster_no_mixed_registration BEFORE INSERT ON wpu_event_registration
WHEN NEW.closes_at>0 AND EXISTS(SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=NEW.event_id)
BEGIN SELECT RAISE(ABORT,'event uses external rosters'); END;
CREATE TRIGGER IF NOT EXISTS wpu_external_roster_keep_published BEFORE UPDATE OF published_json ON wpu_studio_events
WHEN NEW.published_json IS NULL AND EXISTS(SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'imported roster locks published division rules'); END;
