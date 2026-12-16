CREATE TABLE IF NOT EXISTS wpu_community_registration (
  event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id),
  is_open INTEGER NOT NULL DEFAULT 0 CHECK(is_open IN (0,1))
) STRICT;

CREATE TABLE IF NOT EXISTS wpu_community_attendance (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES wpu_studio_events(id),
  account_id TEXT REFERENCES wpu_accounts(id),
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
  checked_in INTEGER NOT NULL DEFAULT 0 CHECK(checked_in IN (0,1)),
  UNIQUE(event_id,account_id)
) STRICT;
CREATE INDEX IF NOT EXISTS wpu_community_attendance_event ON wpu_community_attendance(event_id);

CREATE TRIGGER IF NOT EXISTS wpu_community_archive_guard
BEFORE INSERT ON wpu_studio_event_archives
WHEN EXISTS(SELECT 1 FROM wpu_community_attendance WHERE event_id=NEW.event_id)
BEGIN
  SELECT RAISE(ABORT,'event has WPU entry history');
END;

CREATE TRIGGER IF NOT EXISTS wpu_community_publication_guard
BEFORE UPDATE OF published_json ON wpu_studio_events
WHEN json_extract(OLD.published_json,'$.programme.community.kind') IS NOT NULL
  AND EXISTS(SELECT 1 FROM wpu_community_attendance WHERE event_id=OLD.id)
  AND (NEW.published_json IS NULL
    OR json_extract(NEW.published_json,'$.programme.community.mode') IS NOT json_extract(OLD.published_json,'$.programme.community.mode')
    OR json_extract(NEW.published_json,'$.programme.date') IS NOT json_extract(OLD.published_json,'$.programme.date')
    OR json_extract(NEW.published_json,'$.programme.venue') IS NOT json_extract(OLD.published_json,'$.programme.venue')
    OR json_extract(NEW.published_json,'$.programme.timezone') IS NOT json_extract(OLD.published_json,'$.programme.timezone')
    OR json_extract(NEW.published_json,'$.programme.community.capacity') < (SELECT COUNT(*) FROM wpu_community_attendance WHERE event_id=OLD.id))
BEGIN
  SELECT RAISE(ABORT,'community attendance locks published event settings');
END;

CREATE TRIGGER IF NOT EXISTS wpu_community_registration_reset
AFTER UPDATE OF published_json ON wpu_studio_events
WHEN json_extract(OLD.published_json,'$.programme.community.kind') IS NOT NULL
  AND (NEW.published_json IS NULL
    OR json_extract(NEW.published_json,'$.programme.community.mode') IS NOT json_extract(OLD.published_json,'$.programme.community.mode')
    OR json_extract(NEW.published_json,'$.programme.date') IS NOT json_extract(OLD.published_json,'$.programme.date')
    OR json_extract(NEW.published_json,'$.programme.venue') IS NOT json_extract(OLD.published_json,'$.programme.venue')
    OR json_extract(NEW.published_json,'$.programme.timezone') IS NOT json_extract(OLD.published_json,'$.programme.timezone'))
BEGIN
  UPDATE wpu_community_registration SET is_open=0 WHERE event_id=NEW.id;
END;
