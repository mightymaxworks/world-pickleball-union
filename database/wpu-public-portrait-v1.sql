-- Public portraits are a separate, explicit adult opt-in for the currently
-- uploaded photo. No old photo or result is made public by this migration.
CREATE TABLE IF NOT EXISTS wpu_public_portrait_consent (
  person_id TEXT PRIMARY KEY REFERENCES wpu_player_profiles(person_id) ON DELETE CASCADE,
  photo_version TEXT NOT NULL CHECK(length(photo_version)=36),
  public_token TEXT NOT NULL UNIQUE CHECK(length(public_token)=36),
  consented_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);
-- Capture the identity of each seat at the time its verified result is
-- published. This is server-only, never included in public JSON or exports.
CREATE TABLE IF NOT EXISTS wpu_verified_entrant_portrait_slots (
  event_id TEXT NOT NULL,
  division_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  pair_index INTEGER NOT NULL CHECK(pair_index>=0),
  seat INTEGER NOT NULL CHECK(seat IN (0,1)),
  entry_id TEXT NOT NULL REFERENCES wpu_event_entries(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES wpu_persons(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  PRIMARY KEY(event_id,division_id,revision,pair_index,seat),
  FOREIGN KEY(event_id,division_id) REFERENCES wpu_tournament_runs(event_id,division_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wpu_verified_portrait_person ON wpu_verified_entrant_portrait_slots(person_id,event_id,division_id,revision);
CREATE TRIGGER IF NOT EXISTS wpu_verified_portrait_on_insert AFTER INSERT ON wpu_tournament_runs
WHEN NEW.action='publish' AND NEW.public_revision IS NOT NULL AND NEW.public_json IS NOT NULL BEGIN
  INSERT OR IGNORE INTO wpu_verified_entrant_portrait_slots(event_id,division_id,revision,pair_index,seat,entry_id,person_id,name)
  SELECT NEW.event_id,NEW.division_id,NEW.public_revision,position.key,side.seat,t.id,
    CASE side.seat WHEN 0 THEN t.lead_id ELSE t.partner_id END,
    CASE side.seat WHEN 0 THEN lead.display_name ELSE partner.display_name END
  FROM json_each(NEW.state_json,'$.pairs') position
  JOIN wpu_event_entries t ON t.id=json_extract(position.value,'$.id') AND t.event_id=NEW.event_id AND t.division_id=NEW.division_id AND t.status='confirmed'
  JOIN wpu_persons lead ON lead.id=t.lead_id
  LEFT JOIN wpu_persons partner ON partner.id=t.partner_id
  CROSS JOIN (SELECT 0 AS seat UNION ALL SELECT 1) side
  WHERE typeof(position.key)='integer' AND json_type(position.value,'$.externalPlayers') IS NULL
    AND (side.seat=0 OR partner.id IS NOT NULL)
    AND instr(lead.display_name,' / ')=0 AND (partner.id IS NULL OR instr(partner.display_name,' / ')=0)
    AND json_extract(position.value,'$.label')=CASE WHEN partner.id IS NULL THEN lead.display_name ELSE lead.display_name||' / '||partner.display_name END
    AND json_extract(position.value,'$.label')=json_extract(NEW.public_json,'$.pairs['||position.key||']');
END;
CREATE TRIGGER IF NOT EXISTS wpu_verified_portrait_on_publish AFTER UPDATE OF public_revision ON wpu_tournament_runs
WHEN NEW.action='publish' AND NEW.public_revision IS NOT NULL AND NEW.public_json IS NOT NULL AND NEW.public_revision IS NOT OLD.public_revision BEGIN
  INSERT OR IGNORE INTO wpu_verified_entrant_portrait_slots(event_id,division_id,revision,pair_index,seat,entry_id,person_id,name)
  SELECT NEW.event_id,NEW.division_id,NEW.public_revision,position.key,side.seat,t.id,
    CASE side.seat WHEN 0 THEN t.lead_id ELSE t.partner_id END,
    CASE side.seat WHEN 0 THEN lead.display_name ELSE partner.display_name END
  FROM json_each(NEW.state_json,'$.pairs') position
  JOIN wpu_event_entries t ON t.id=json_extract(position.value,'$.id') AND t.event_id=NEW.event_id AND t.division_id=NEW.division_id AND t.status='confirmed'
  JOIN wpu_persons lead ON lead.id=t.lead_id
  LEFT JOIN wpu_persons partner ON partner.id=t.partner_id
  CROSS JOIN (SELECT 0 AS seat UNION ALL SELECT 1) side
  WHERE typeof(position.key)='integer' AND json_type(position.value,'$.externalPlayers') IS NULL
    AND (side.seat=0 OR partner.id IS NOT NULL)
    AND instr(lead.display_name,' / ')=0 AND (partner.id IS NULL OR instr(partner.display_name,' / ')=0)
    AND json_extract(position.value,'$.label')=CASE WHEN partner.id IS NULL THEN lead.display_name ELSE lead.display_name||' / '||partner.display_name END
    AND json_extract(position.value,'$.label')=json_extract(NEW.public_json,'$.pairs['||position.key||']');
END;
