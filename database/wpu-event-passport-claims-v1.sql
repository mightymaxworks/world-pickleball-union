-- A claim links an external roster player to one WPU person. It does not copy results.
CREATE TABLE wpu_event_passport_claims(
  event_id TEXT NOT NULL REFERENCES wpu_studio_events(id),
  player_key TEXT NOT NULL,
  token_hash TEXT UNIQUE,
  email_hash TEXT,
  person_id TEXT REFERENCES wpu_persons(id),
  expires_at INTEGER,
  linked_at INTEGER,
  revoked_at INTEGER,
  revision INTEGER NOT NULL DEFAULT 1,
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  action TEXT NOT NULL CHECK(action IN ('issue','claim','revoke')),
  reason TEXT,
  PRIMARY KEY(event_id,player_key),
  CHECK(length(player_key)=73 AND substr(player_key,1,9)='external:'),
  CHECK(action<>'issue' OR (token_hash IS NOT NULL AND expires_at IS NOT NULL AND person_id IS NULL AND linked_at IS NULL AND revoked_at IS NULL)),
  CHECK(action<>'claim' OR (token_hash IS NOT NULL AND person_id IS NOT NULL AND linked_at IS NOT NULL AND revoked_at IS NULL)),
  CHECK(action<>'revoke' OR (token_hash IS NULL AND email_hash IS NULL AND person_id IS NULL AND revoked_at IS NOT NULL AND length(reason) BETWEEN 1 AND 300))
);
CREATE INDEX idx_wpu_event_passport_claims_person ON wpu_event_passport_claims(person_id,event_id);
CREATE TABLE wpu_event_passport_claim_audit(
  sequence INTEGER PRIMARY KEY,
  event_id TEXT NOT NULL,
  player_key TEXT NOT NULL,
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  person_id TEXT REFERENCES wpu_persons(id),
  action TEXT NOT NULL CHECK(action IN ('issue','claim','revoke')),
  reason TEXT,
  recorded_at INTEGER NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY(event_id,player_key) REFERENCES wpu_event_passport_claims(event_id,player_key)
);
CREATE TRIGGER wpu_claim_audit_insert AFTER INSERT ON wpu_event_passport_claims
BEGIN
  INSERT INTO wpu_event_passport_claim_audit(event_id,player_key,actor_account_id,person_id,action,reason)
  VALUES(NEW.event_id,NEW.player_key,NEW.actor_account_id,NEW.person_id,NEW.action,NEW.reason);
END;
CREATE TRIGGER wpu_claim_audit_update AFTER UPDATE ON wpu_event_passport_claims
BEGIN
  INSERT INTO wpu_event_passport_claim_audit(event_id,player_key,actor_account_id,person_id,action,reason)
  VALUES(NEW.event_id,NEW.player_key,NEW.actor_account_id,coalesce(NEW.person_id,OLD.person_id),NEW.action,NEW.reason);
END;
-- Use the locked roster position of the published result, never a name search.
CREATE VIEW wpu_external_claim_verified_entries AS
SELECT e.id AS event_id,e.slug,e.organisation_id,json_extract(e.published_json,'$.programme.title') AS event_title,
  x.division_id,r.division_name,r.event_date,x.public_revision,x.public_json, pos.key AS pair_index,
  json_extract(p.value,'$.key') AS player_key,json_extract(p.value,'$.name') AS player_name,
  json_extract(entry.value,CASE p.key WHEN 0 THEN '$.players[1].name' ELSE '$.players[0].name' END) AS partner
FROM wpu_tournament_runs x
JOIN wpu_studio_events e ON e.id=x.event_id
JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id AND r.closes_at=0
JOIN wpu_event_external_rosters er ON er.event_id=x.event_id AND er.division_id=x.division_id
JOIN json_each(x.state_json,'$.pairs') pos
JOIN json_each(er.entries_json) entry ON json_extract(entry.value,'$.id')=json_extract(pos.value,'$.id')
JOIN json_each(entry.value,'$.players') p
WHERE e.published_json IS NOT NULL AND x.public_json IS NOT NULL
  AND json_type(x.public_json,'$.pairs['||pos.key||']')='text'
  AND EXISTS(SELECT 1 FROM json_each(pos.value,'$.externalPlayers') k WHERE k.value=json_extract(p.value,'$.key'));
