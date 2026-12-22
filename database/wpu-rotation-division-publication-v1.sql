-- C9D isolated development contract. Apply only after rotation publication v1.
-- Mixed-format results have their own append-only edition history; beside the
-- programme and ordinary tournament results, never inside or replacing them.
-- This migration deliberately does not enable mixed programme publication or
-- expose a public route. No existing rows are changed, no ranking side effects.
CREATE TABLE IF NOT EXISTS wpu_rotation_division_result_editions (
 event_id TEXT NOT NULL,
 division_id TEXT NOT NULL,
 edition INTEGER NOT NULL CHECK(edition>=1),
 action TEXT NOT NULL CHECK(action IN ('publish','withdraw')),
 event_revision INTEGER NOT NULL CHECK(event_revision>=1),
 run_revision INTEGER NOT NULL CHECK(run_revision>=1),
 allocation_revision INTEGER NOT NULL CHECK(allocation_revision>=1),
 receipt TEXT NOT NULL CHECK(length(receipt)=64 AND receipt NOT GLOB '*[^0-9a-f]*'),
 result_json TEXT CHECK(result_json IS NULL OR (json_valid(result_json) AND length(CAST(result_json AS BLOB))<=750000)),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(event_id,division_id,edition),
 FOREIGN KEY(event_id,division_id) REFERENCES wpu_rotation_drafts(event_id,division_id),
 CHECK((action='publish' AND result_json IS NOT NULL) OR (action='withdraw' AND result_json IS NULL))
);
-- One next edition, alternating actions. Withdrawal references the exact
-- published revision tuple. An outdated confirmation cannot withdraw a newer
-- edition. The eventual service must reconstruct and compare the full receipt.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_edition_sequence BEFORE INSERT ON wpu_rotation_division_result_editions
WHEN NEW.edition<>COALESCE((SELECT max(p.edition)+1 FROM wpu_rotation_division_result_editions p WHERE p.event_id=NEW.event_id AND p.division_id=NEW.division_id),1)
 OR (NEW.action='publish' AND COALESCE((SELECT p.action FROM wpu_rotation_division_result_editions p WHERE p.event_id=NEW.event_id AND p.division_id=NEW.division_id ORDER BY p.edition DESC LIMIT 1),'withdraw')<>'withdraw')
 OR (NEW.action='withdraw' AND NOT EXISTS(SELECT 1 FROM wpu_rotation_division_result_editions p WHERE p.event_id=NEW.event_id AND p.division_id=NEW.division_id AND p.edition=NEW.edition-1 AND p.action='publish' AND p.event_revision=NEW.event_revision AND p.run_revision=NEW.run_revision AND p.allocation_revision=NEW.allocation_revision))
BEGIN SELECT RAISE(ABORT,'stale rotation result edition'); END;

-- Only a verified organiser of the owning organisation may write an edition.
-- This intentionally mirrors organiserPredicate, and rejects archived events.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_edition_scope BEFORE INSERT ON wpu_rotation_division_result_editions
WHEN NOT EXISTS(SELECT 1 FROM wpu_studio_events e
 JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
 JOIN wpu_role_assignments r ON r.scope_id=o.id AND r.scope_type='organisation' AND r.role='organiser' AND r.revoked_at IS NULL
 JOIN wpu_accounts a ON a.id=r.account_id AND a.status='active'
 WHERE e.id=NEW.event_id AND a.id=NEW.actor_account_id
 AND EXISTS(SELECT 1 FROM wpu_auth_emails x WHERE x.account_id=a.id AND x.verified_at IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives x WHERE x.event_id=e.id))
BEGIN SELECT RAISE(ABORT,'rotation result organiser scope unavailable'); END;

-- A publish is valid only on a current, already-public MIXED programme, with
-- a completed, revision-matched rotation run and active completed allocation.
-- The service will bind an explicit name-only projection to the source receipt;
-- the DB also checks the basic snapshot contract, count and fixture scores.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_edition_source BEFORE INSERT ON wpu_rotation_division_result_editions
WHEN NEW.action='publish' AND NOT COALESCE((
 EXISTS(SELECT 1 FROM wpu_studio_events e JOIN wpu_rotation_drafts r ON r.event_id=e.id AND r.division_id=NEW.division_id
 JOIN wpu_rotation_active_allocations a ON a.event_id=r.event_id AND a.division_id=r.division_id
 WHERE e.id=NEW.event_id AND e.revision=NEW.event_revision AND e.published_revision=e.revision
 AND e.published_json IS NOT NULL AND json_extract(e.published_json,'$.rotationVerifiedVersion') IS NULL
 AND (SELECT count(*) FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.id')=NEW.division_id AND json_extract(d.value,'$.kind')='rotational-doubles')=1
 AND EXISTS(SELECT 1 FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.kind')<>'rotational-doubles')
 AND r.event_revision=e.revision AND r.revision=NEW.run_revision AND a.active=1 AND a.revision=NEW.allocation_revision
 AND json_array_length(a.booking_json)>0
 AND NOT EXISTS(SELECT 1 FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'complete' OR json_type(m.value,'$.games') IS NOT 'array' OR json_array_length(m.value,'$.games')<1)
 AND NOT EXISTS(SELECT 1 FROM json_each(a.booking_json) b WHERE json_extract(b.value,'$.status') IS NOT 'complete')
 AND json_extract(NEW.result_json,'$.division')=NEW.division_id
 AND json_extract(NEW.result_json,'$.runRevision')=NEW.run_revision
 AND json_extract(NEW.result_json,'$.allocationRevision')=NEW.allocation_revision
 AND json_extract(NEW.result_json,'$.scoring')=json_extract(r.state_json,'$.scoring')
 AND json_extract(NEW.result_json,'$.tieBreaks')=json_extract(r.state_json,'$.tieBreaks')
 AND json_extract(NEW.result_json,'$.totalMatches')=json_array_length(a.booking_json)
 AND (SELECT count(*) FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m)=json_array_length(a.booking_json)
 AND (SELECT count(*) FROM json_each(NEW.result_json,'$.rounds') rr,json_each(rr.value,'$.matches') m)=json_array_length(a.booking_json)
 AND NOT EXISTS(SELECT 1 FROM json_each(a.booking_json) b WHERE (SELECT count(*) FROM json_each(NEW.result_json,'$.rounds') pr,json_each(pr.value,'$.matches') pm
 WHERE json_extract(pm.value,'$.id')=json_extract(b.value,'$.id') AND json_extract(pm.value,'$.court')=json_extract(b.value,'$.court') AND json_extract(pm.value,'$.date')=json_extract(b.value,'$.date') AND json_extract(pm.value,'$.start')=json_extract(b.value,'$.start'))<>1)
 AND NOT EXISTS(SELECT 1 FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m
 WHERE (SELECT count(*) FROM json_each(NEW.result_json,'$.rounds') pr,json_each(pr.value,'$.matches') pm WHERE json_extract(pr.value,'$.number')=json_extract(rr.value,'$.number') AND json_extract(pm.value,'$.id')=json_extract(m.value,'$.id') AND json_extract(pm.value,'$.games')=json_extract(m.value,'$.games'))<>1))
 AND json_type(NEW.result_json)='object'
 AND json_type(NEW.result_json,'$.standings')='array' AND json_array_length(NEW.result_json,'$.standings')>0
 AND json_type(NEW.result_json,'$.rounds')='array'
 AND NOT EXISTS(SELECT 1 FROM json_each(NEW.result_json) k WHERE k.key NOT IN ('division','runRevision','allocationRevision','totalMatches','scoring','tieBreaks','standings','rounds'))
 AND NOT EXISTS(SELECT 1 FROM json_each(NEW.result_json,'$.standings') p WHERE json_type(p.value) IS NOT 'object' OR json_type(p.value,'$.name') IS NOT 'text' OR (json_type(p.value,'$.rank') IS NOT 'integer' AND json_type(p.value,'$.rank') IS NOT 'null') OR json_type(p.value,'$.played') IS NOT 'integer' OR json_type(p.value,'$.wins') IS NOT 'integer' OR json_type(p.value,'$.losses') IS NOT 'integer' OR json_type(p.value,'$.pointsFor') IS NOT 'integer' OR json_type(p.value,'$.pointsAgainst') IS NOT 'integer' OR json_type(p.value,'$.pointDifference') IS NOT 'integer')
 AND NOT EXISTS(SELECT 1 FROM json_each(NEW.result_json,'$.standings') p,json_each(p.value) k WHERE k.key NOT IN ('name','rank','played','wins','losses','pointsFor','pointsAgainst','pointDifference'))
 AND NOT EXISTS(SELECT 1 FROM json_each(NEW.result_json,'$.rounds') rr,json_each(rr.value) k WHERE k.key NOT IN ('number','matches'))
 AND NOT EXISTS(SELECT 1 FROM json_each(NEW.result_json,'$.rounds') rr,json_each(rr.value,'$.matches') m WHERE json_type(m.value,'$.sideA') IS NOT 'array' OR json_array_length(m.value,'$.sideA')<>2 OR json_type(m.value,'$.sideB') IS NOT 'array' OR json_array_length(m.value,'$.sideB')<>2 OR EXISTS(SELECT 1 FROM json_each(m.value,'$.sideA') x WHERE x.type<>'text') OR EXISTS(SELECT 1 FROM json_each(m.value,'$.sideB') x WHERE x.type<>'text'))
 AND NOT EXISTS(SELECT 1 FROM json_each(NEW.result_json,'$.rounds') rr,json_each(rr.value,'$.matches') m,json_each(m.value) k WHERE k.key NOT IN ('id','sideA','sideB','games','court','date','start'))
),0)
BEGIN SELECT RAISE(ABORT,'rotation result source incomplete or changed'); END;

CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_edition_no_update BEFORE UPDATE ON wpu_rotation_division_result_editions
BEGIN SELECT RAISE(ABORT,'rotation result editions are append only'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_edition_no_delete BEFORE DELETE ON wpu_rotation_division_result_editions
BEGIN SELECT RAISE(ABORT,'rotation result editions are append only'); END;

-- The latest action is authoritative, not whether the organisation happens
-- to be public today. A correction requires withdrawal of THIS division only.
CREATE VIEW IF NOT EXISTS wpu_rotation_division_result_latest AS
 SELECT p.* FROM wpu_rotation_division_result_editions p
 WHERE p.edition=(SELECT max(x.edition) FROM wpu_rotation_division_result_editions x WHERE x.event_id=p.event_id AND x.division_id=p.division_id);
CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_run_lock BEFORE UPDATE ON wpu_rotation_drafts
WHEN EXISTS(SELECT 1 FROM wpu_rotation_division_result_latest p WHERE p.event_id=OLD.event_id AND p.division_id=OLD.division_id AND p.action='publish')
BEGIN SELECT RAISE(ABORT,'withdraw this rotation division result before correction'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_division_result_allocation_lock BEFORE UPDATE ON wpu_rotation_active_allocations
WHEN EXISTS(SELECT 1 FROM wpu_rotation_division_result_latest p WHERE p.event_id=OLD.event_id AND p.division_id=OLD.division_id AND p.action='publish')
BEGIN SELECT RAISE(ABORT,'withdraw this rotation division result before correction'); END;

-- A read model with no actor, receipt, private roster or internal run JSON.
-- Public handlers must still validate the explicit projection before rendering.
CREATE VIEW IF NOT EXISTS wpu_rotation_division_public_results AS
 SELECT p.event_id,p.division_id,p.edition,e.slug,p.result_json
 FROM wpu_rotation_division_result_latest p
 JOIN wpu_studio_events e ON e.id=p.event_id
 JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
 JOIN wpu_rotation_drafts r ON r.event_id=p.event_id AND r.division_id=p.division_id AND r.revision=p.run_revision
 JOIN wpu_rotation_active_allocations a ON a.event_id=p.event_id AND a.division_id=p.division_id AND a.active=1 AND a.revision=p.allocation_revision
 WHERE p.action='publish' AND e.revision=p.event_revision AND e.published_revision=e.revision AND e.published_json IS NOT NULL
 AND json_extract(e.published_json,'$.rotationVerifiedVersion') IS NULL
 AND EXISTS(SELECT 1 FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.id')=p.division_id AND json_extract(d.value,'$.kind')='rotational-doubles')
 AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives x WHERE x.event_id=e.id);

-- The earlier rotation-only migration excluded rotational divisions from the
-- on-PUBLISH attachment trigger. Make post-publication roster imports follow
-- the same rule before a mixed programme can ever be enabled. Ordinary
-- registration behaviour remains exactly the existing private-roster trigger.
DROP TRIGGER IF EXISTS wpu_external_roster_attach;
CREATE TRIGGER wpu_external_roster_attach AFTER INSERT ON wpu_event_external_rosters
BEGIN
 INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone,paused)
 SELECT e.id,NEW.division_id,json_extract(d.value,'$.name'),
  CASE WHEN json_extract(d.value,'$.kind') IN ('mens-singles','womens-singles') THEN 'singles' ELSE json_extract(d.value,'$.kind') END,
  json_extract(d.value,'$.capacity'),0,0,'SGD','','',json(d.value),
  json_extract(e.published_json,'$.programme.date'),json_extract(e.published_json,'$.programme.venue'),json_extract(e.published_json,'$.programme.timezone'),1
 FROM wpu_studio_events e JOIN json_each(e.published_json,'$.programme.divisions') d
 WHERE e.id=NEW.event_id AND e.revision=NEW.event_revision AND e.revision=e.published_revision
 AND json_extract(d.value,'$.id')=NEW.division_id AND json_extract(d.value,'$.kind')<>'rotational-doubles';
END;
