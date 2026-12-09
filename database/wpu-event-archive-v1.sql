-- Remove unused or external-only events from public view without destroying records.
CREATE TABLE wpu_studio_event_archives(
  event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  archived_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TRIGGER wpu_event_archive_apply AFTER INSERT ON wpu_studio_event_archives
BEGIN
  SELECT CASE WHEN EXISTS(SELECT 1 FROM wpu_event_entries WHERE event_id=NEW.event_id)
    THEN RAISE(ABORT,'event has WPU entry history') END;
  UPDATE wpu_event_registration SET paused=1 WHERE event_id=NEW.event_id;
  UPDATE wpu_studio_events SET published_json=NULL,published_revision=NULL,published_at=NULL,
    revision=revision+1,actor_account_id=NEW.actor_account_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.event_id;
END;
CREATE TRIGGER wpu_event_archive_no_publish BEFORE UPDATE OF published_json ON wpu_studio_events
WHEN NEW.published_json IS NOT NULL AND EXISTS(SELECT 1 FROM wpu_studio_event_archives WHERE event_id=NEW.id)
BEGIN SELECT RAISE(ABORT,'archived event cannot be published'); END;
DROP TRIGGER wpu_external_roster_keep_published;
CREATE TRIGGER wpu_external_roster_keep_published BEFORE UPDATE OF published_json ON wpu_studio_events
WHEN NEW.published_json IS NULL AND EXISTS(SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=OLD.id)
  AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'imported roster locks published division rules'); END;
