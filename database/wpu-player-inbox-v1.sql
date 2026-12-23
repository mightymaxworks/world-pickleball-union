-- V15b.1: native entries, committed schedule-change notices and verified results.
-- Additive, no backfill, no existing event is enrolled. The WPU pilot adapter
-- enrolls ONLY future events created in a server-reserved fictional workspace.
CREATE TABLE wpu_player_inbox_scopes (
  event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id) ON DELETE CASCADE,
  enabled_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE wpu_player_inbox_notices (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16)))),
  event_id TEXT NOT NULL REFERENCES wpu_studio_events(id) ON DELETE CASCADE,
  division_id TEXT NOT NULL,
  entry_id TEXT NOT NULL REFERENCES wpu_event_entries(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES wpu_persons(id),
  kind TEXT NOT NULL CHECK(kind IN ('invited','waitlisted','offered','ready','paying','confirmed','withdrawn','expired','schedule-changed','results','results-corrected')),
  source_revision INTEGER,
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY(event_id,division_id) REFERENCES wpu_event_registration(event_id,division_id),
  CHECK((kind IN ('schedule-changed','results','results-corrected'))=(source_revision IS NOT NULL))
);
CREATE UNIQUE INDEX idx_wpu_inbox_source_revision ON wpu_player_inbox_notices(entry_id,person_id,kind,source_revision) WHERE source_revision IS NOT NULL;
CREATE INDEX idx_wpu_inbox_person_sequence ON wpu_player_inbox_notices(person_id,sequence DESC);
CREATE INDEX idx_wpu_inbox_entry_sequence ON wpu_player_inbox_notices(entry_id,person_id,sequence DESC);
CREATE TABLE wpu_player_inbox_receipts (
  account_id TEXT NOT NULL REFERENCES wpu_accounts(id) ON DELETE CASCADE,
  notice_id TEXT NOT NULL REFERENCES wpu_player_inbox_notices(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(account_id,notice_id)
);
CREATE TRIGGER wpu_inbox_new_fictional_event AFTER INSERT ON wpu_studio_events
WHEN NEW.organisation_id LIKE 'organiser-pilot:%' AND NEW.id LIKE 'a2d2e9d7-7a58-8%'
BEGIN
  INSERT INTO wpu_player_inbox_scopes(event_id) VALUES(NEW.id);
END;
-- Entry notices are produced in the sporting transaction, only for scoped
-- published events with a verified host. Repeating an unchanged mutation is
-- not a notification; genuine later status transitions create a new notice.
CREATE TRIGGER wpu_inbox_native_entry_insert AFTER INSERT ON wpu_event_entries
WHEN EXISTS (
  SELECT 1 FROM wpu_player_inbox_scopes s JOIN wpu_studio_events e ON e.id=s.event_id
  JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
  WHERE s.event_id=NEW.event_id AND e.published_json IS NOT NULL
)
BEGIN
  INSERT INTO wpu_player_inbox_notices(event_id,division_id,entry_id,person_id,kind)
  SELECT NEW.event_id,NEW.division_id,NEW.id,p.id,NEW.status
  FROM wpu_persons p WHERE p.id IN (NEW.lead_id,NEW.partner_id);
END;
CREATE TRIGGER wpu_inbox_native_entry_change AFTER UPDATE OF status,partner_id,lead_id ON wpu_event_entries
WHEN (OLD.status IS NOT NEW.status OR OLD.partner_id IS NOT NEW.partner_id OR OLD.lead_id IS NOT NEW.lead_id)
AND EXISTS (
  SELECT 1 FROM wpu_player_inbox_scopes s JOIN wpu_studio_events e ON e.id=s.event_id
  JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
  WHERE s.event_id=NEW.event_id AND e.published_json IS NOT NULL
)
BEGIN
  INSERT INTO wpu_player_inbox_notices(event_id,division_id,entry_id,person_id,kind)
  SELECT NEW.event_id,NEW.division_id,NEW.id,p.id,NEW.status
  FROM wpu_persons p WHERE p.id IN (NEW.lead_id,NEW.partner_id);
END;
-- In the same transaction as the existing revision audit. No unpublished
-- fixture times, scores, participant names or payment data are copied.
CREATE TRIGGER wpu_inbox_native_run_audit AFTER INSERT ON wpu_tournament_run_audit
WHEN NEW.action IN ('schedule','publish') AND EXISTS(
 SELECT 1 FROM wpu_player_inbox_scopes s JOIN wpu_studio_events e ON e.id=s.event_id
 JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
 WHERE s.event_id=NEW.event_id AND e.published_json IS NOT NULL
)
BEGIN
 INSERT INTO wpu_player_inbox_notices(event_id,division_id,entry_id,person_id,kind,source_revision)
 SELECT DISTINCT NEW.event_id,NEW.division_id,t.id,p.id,
   CASE WHEN NEW.action='schedule' THEN 'schedule-changed'
        WHEN EXISTS(SELECT 1 FROM wpu_tournament_run_audit old
          WHERE old.event_id=NEW.event_id AND old.division_id=NEW.division_id
           AND old.action='publish' AND old.revision<NEW.revision) THEN 'results-corrected'
        ELSE 'results' END,NEW.revision
 FROM wpu_event_entries t
 JOIN wpu_persons p ON p.id IN (t.lead_id,t.partner_id)
 JOIN wpu_studio_events e ON e.id=t.event_id
 JOIN wpu_tournament_runs x ON x.event_id=t.event_id AND x.division_id=t.division_id
 LEFT JOIN wpu_event_schedule_drafts d ON d.event_id=t.event_id
 WHERE t.event_id=NEW.event_id AND t.division_id=NEW.division_id AND t.status='confirmed'
 AND (
  (NEW.action='publish' AND x.public_json IS NOT NULL AND x.public_revision=NEW.revision
    AND EXISTS(SELECT 1 FROM json_each(x.state_json,'$.pairs') pos WHERE json_extract(pos.value,'$.id')=t.id))
  OR (NEW.action='schedule'
    AND coalesce(json_extract(d.plan_json,'$.publication.stage'),CASE WHEN json_extract(e.draft_json,'$._scheduleVisibility')='staged-v1' THEN 'private' ELSE 'fixtures' END)='fixtures'
    AND EXISTS(SELECT 1 FROM json_each(NEW.detail_json,'$.notices') n JOIN json_each(n.value,'$.entries') id WHERE id.value=t.id))
 )
 ON CONFLICT DO NOTHING;
END;
