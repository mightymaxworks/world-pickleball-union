-- C9 isolated development schema. Do not apply to production until the
-- rotation format, roster, shared-court and publication contracts are integrated.
-- No backfill, ranking points or modifications to existing tournament tables.
CREATE TABLE IF NOT EXISTS wpu_rotation_drafts(
 event_id TEXT NOT NULL REFERENCES wpu_studio_events(id),
 division_id TEXT NOT NULL,
 event_revision INTEGER NOT NULL CHECK(event_revision>=1),
 roster_receipt TEXT NOT NULL,
 roster_digest TEXT NOT NULL CHECK(length(roster_digest)=64),
 revision INTEGER NOT NULL CHECK(revision>=1),
 state_json TEXT NOT NULL CHECK(json_valid(state_json) AND length(CAST(state_json AS BLOB))<=750000),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 action TEXT NOT NULL CHECK(action IN ('create','replan','start','score','correct','replace-round')),
 detail_json TEXT NOT NULL CHECK(json_valid(detail_json) AND length(CAST(detail_json AS BLOB))<=32768),
 PRIMARY KEY(event_id,division_id),
 CHECK(COALESCE(json_extract(state_json,'$.version')=1 AND json_extract(state_json,'$.revision')=revision,0))
);
CREATE TABLE IF NOT EXISTS wpu_rotation_draft_audit(
 event_id TEXT NOT NULL,
 division_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 action TEXT NOT NULL,
 detail_json TEXT NOT NULL CHECK(json_valid(detail_json)),
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(event_id,division_id,revision),
 FOREIGN KEY(event_id,division_id) REFERENCES wpu_rotation_drafts(event_id,division_id)
);
CREATE TRIGGER IF NOT EXISTS wpu_rotation_draft_first_revision BEFORE INSERT ON wpu_rotation_drafts
WHEN NEW.revision<>1 OR NEW.action<>'create'
BEGIN SELECT RAISE(ABORT,'invalid first rotation revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_draft_next_revision BEFORE UPDATE ON wpu_rotation_drafts
WHEN NEW.revision<>OLD.revision+1 OR NEW.event_id<>OLD.event_id OR NEW.division_id<>OLD.division_id
 OR NEW.action='create'
 OR (NEW.action<>'replan' AND (NEW.event_revision<>OLD.event_revision OR NEW.roster_receipt<>OLD.roster_receipt OR NEW.roster_digest<>OLD.roster_digest))
 OR (NEW.action='replan' AND (EXISTS(SELECT 1 FROM json_each(OLD.state_json,'$.rounds') r, json_each(r.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'planned')
 OR EXISTS(SELECT 1 FROM json_each(NEW.state_json,'$.rounds') r, json_each(r.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'planned')))
BEGIN SELECT RAISE(ABORT,'invalid rotation revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_draft_audit_insert AFTER INSERT ON wpu_rotation_drafts
BEGIN
 INSERT INTO wpu_rotation_draft_audit(event_id,division_id,revision,actor_account_id,action,detail_json)
 VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.actor_account_id,NEW.action,NEW.detail_json);
END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_draft_audit_update AFTER UPDATE ON wpu_rotation_drafts
BEGIN
 INSERT INTO wpu_rotation_draft_audit(event_id,division_id,revision,actor_account_id,action,detail_json)
 VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.actor_account_id,NEW.action,NEW.detail_json);
END;

-- Reviewed planning snapshot only. These are not active court reservations.
CREATE TABLE IF NOT EXISTS wpu_rotation_court_plans(
 event_id TEXT NOT NULL,
 division_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 run_revision INTEGER NOT NULL CHECK(run_revision>=1),
 event_revision INTEGER NOT NULL CHECK(event_revision>=1),
 schedule_revision INTEGER NOT NULL CHECK(schedule_revision>=1),
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64),
 plan_json TEXT NOT NULL CHECK(json_valid(plan_json) AND length(CAST(plan_json AS BLOB))<=250000),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 PRIMARY KEY(event_id,division_id),
 FOREIGN KEY(event_id,division_id) REFERENCES wpu_rotation_drafts(event_id,division_id)
);
CREATE TABLE IF NOT EXISTS wpu_rotation_court_plan_audit(
 event_id TEXT NOT NULL, division_id TEXT NOT NULL, revision INTEGER NOT NULL,
 run_revision INTEGER NOT NULL, event_revision INTEGER NOT NULL, schedule_revision INTEGER NOT NULL,
 source_digest TEXT NOT NULL, plan_json TEXT NOT NULL, actor_account_id TEXT NOT NULL,
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(event_id,division_id,revision),
 FOREIGN KEY(event_id,division_id) REFERENCES wpu_rotation_court_plans(event_id,division_id)
);
CREATE TRIGGER IF NOT EXISTS wpu_rotation_court_plan_insert_revision BEFORE INSERT ON wpu_rotation_court_plans
WHEN NEW.revision<>1 BEGIN SELECT RAISE(ABORT,'invalid first private court plan revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_court_plan_update_revision BEFORE UPDATE ON wpu_rotation_court_plans
WHEN NEW.revision<>OLD.revision+1 OR NEW.event_id<>OLD.event_id OR NEW.division_id<>OLD.division_id
BEGIN SELECT RAISE(ABORT,'invalid private court plan revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_court_plan_audit_insert AFTER INSERT ON wpu_rotation_court_plans
BEGIN INSERT INTO wpu_rotation_court_plan_audit(event_id,division_id,revision,run_revision,event_revision,schedule_revision,source_digest,plan_json,actor_account_id)
VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.run_revision,NEW.event_revision,NEW.schedule_revision,NEW.source_digest,NEW.plan_json,NEW.actor_account_id); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_court_plan_audit_update AFTER UPDATE ON wpu_rotation_court_plans
BEGIN INSERT INTO wpu_rotation_court_plan_audit(event_id,division_id,revision,run_revision,event_revision,schedule_revision,source_digest,plan_json,actor_account_id)
VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.run_revision,NEW.event_revision,NEW.schedule_revision,NEW.source_digest,NEW.plan_json,NEW.actor_account_id); END;

-- Active allocation contract, not yet promoted by any application endpoint.
-- Private plan saves do not insert here. A future activation transaction
-- must revalidate all peers and require an explicitly reviewed plan receipt.
CREATE TABLE IF NOT EXISTS wpu_rotation_active_allocations(
 event_id TEXT NOT NULL, division_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 active INTEGER NOT NULL CHECK(active IN (0,1)),
 booking_json TEXT NOT NULL CHECK(json_valid(booking_json) AND json_type(booking_json)='array' AND length(CAST(booking_json AS BLOB))<=750000),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 PRIMARY KEY(event_id,division_id),
 FOREIGN KEY(event_id,division_id) REFERENCES wpu_rotation_drafts(event_id,division_id),
 CHECK(active=1 OR json_array_length(booking_json)=0)
);
CREATE TABLE IF NOT EXISTS wpu_rotation_active_allocation_audit(
 event_id TEXT NOT NULL, division_id TEXT NOT NULL, revision INTEGER NOT NULL,
 active INTEGER NOT NULL, booking_json TEXT NOT NULL, actor_account_id TEXT NOT NULL,
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(event_id,division_id,revision),
 FOREIGN KEY(event_id,division_id) REFERENCES wpu_rotation_active_allocations(event_id,division_id)
);
CREATE TRIGGER IF NOT EXISTS wpu_rotation_active_first BEFORE INSERT ON wpu_rotation_active_allocations
WHEN NEW.revision<>1 OR NEW.active<>1 BEGIN SELECT RAISE(ABORT,'invalid first active allocation'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_active_next BEFORE UPDATE ON wpu_rotation_active_allocations
WHEN NEW.revision<>OLD.revision+1 OR NEW.event_id<>OLD.event_id OR NEW.division_id<>OLD.division_id
BEGIN SELECT RAISE(ABORT,'invalid active allocation revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_active_no_delete BEFORE DELETE ON wpu_rotation_active_allocations
BEGIN SELECT RAISE(ABORT,'release active allocation by revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_active_audit_insert AFTER INSERT ON wpu_rotation_active_allocations
BEGIN INSERT INTO wpu_rotation_active_allocation_audit(event_id,division_id,revision,active,booking_json,actor_account_id)
VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.active,NEW.booking_json,NEW.actor_account_id); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_active_audit_update AFTER UPDATE ON wpu_rotation_active_allocations
BEGIN INSERT INTO wpu_rotation_active_allocation_audit(event_id,division_id,revision,active,booking_json,actor_account_id)
VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.active,NEW.booking_json,NEW.actor_account_id); END;

-- A private reservation must remain bound to the reviewed revision and roster.
-- Until scoring has its own atomic run/allocation transaction no run edits
-- are allowed while reserved. Release is available only before play begins.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_reserved_event BEFORE UPDATE OF revision,draft_json,published_json,published_revision ON wpu_studio_events
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=OLD.id AND a.active=1)
 AND (NEW.revision<>OLD.revision OR NEW.draft_json<>OLD.draft_json OR NEW.published_json IS NOT OLD.published_json OR NEW.published_revision IS NOT OLD.published_revision)
BEGIN SELECT RAISE(ABORT,'release private rotation courts first'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_reserved_roster_insert BEFORE INSERT ON wpu_event_external_rosters
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=NEW.event_id AND a.division_id=NEW.division_id AND a.active=1)
BEGIN SELECT RAISE(ABORT,'release private rotation courts first'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_reserved_roster_update BEFORE UPDATE ON wpu_event_external_rosters
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=OLD.event_id AND a.division_id=OLD.division_id AND a.active=1)
BEGIN SELECT RAISE(ABORT,'release private rotation courts first'); END;
CREATE TRIGGER IF NOT EXISTS wpu_rotation_reserved_roster_delete BEFORE DELETE ON wpu_event_external_rosters
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=OLD.event_id AND a.division_id=OLD.division_id AND a.active=1)
BEGIN SELECT RAISE(ABORT,'release private rotation courts first'); END;
-- A reserved run can only advance through a matching allocation revision.
-- Compare the exact old/new fixture and prohibit edits outside that fixture.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_reserved_run BEFORE UPDATE ON wpu_rotation_drafts
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=OLD.event_id AND a.division_id=OLD.division_id AND a.active=1)
 AND NOT EXISTS(
 SELECT 1 FROM wpu_rotation_active_allocations a,json_each(a.booking_json) b,
 json_each(OLD.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m
 WHERE a.event_id=OLD.event_id AND a.division_id=OLD.division_id AND a.active=1
 AND a.revision=json_extract(NEW.detail_json,'$.allocationRevision')
 AND json_extract(m.value,'$.id')=json_extract(NEW.detail_json,'$.fixture')
 AND json_extract(b.value,'$.id')=json_extract(m.value,'$.id')
 AND json_remove(NEW.state_json,'$.revision','$.rounds['||rr.key||'].matches['||m.key||'].status','$.rounds['||rr.key||'].matches['||m.key||'].games')
 =json_remove(OLD.state_json,'$.revision','$.rounds['||rr.key||'].matches['||m.key||'].status','$.rounds['||rr.key||'].matches['||m.key||'].games')
 AND (
 (NEW.action='start' AND json_extract(m.value,'$.status')='planned' AND json_extract(b.value,'$.status')='scheduled'
 AND json_extract(NEW.state_json,'$.rounds['||rr.key||'].matches['||m.key||'].status')='started'
 AND json_type(NEW.state_json,'$.rounds['||rr.key||'].matches['||m.key||'].games') IS NULL)
 OR (NEW.action='score' AND ((json_extract(m.value,'$.status')='planned' AND json_extract(b.value,'$.status')='scheduled') OR (json_extract(m.value,'$.status')='started' AND json_extract(b.value,'$.status')='playing'))
 AND json_extract(NEW.state_json,'$.rounds['||rr.key||'].matches['||m.key||'].status')='complete'
 AND json_type(NEW.state_json,'$.rounds['||rr.key||'].matches['||m.key||'].games')='array'
 AND julianday(json_extract(NEW.detail_json,'$.finishedAt')) IS NOT NULL)
 OR (NEW.action='correct' AND json_extract(m.value,'$.status')='complete' AND json_extract(b.value,'$.status')='complete'
 AND json_extract(NEW.state_json,'$.rounds['||rr.key||'].matches['||m.key||'].status')='complete'
 AND json_type(NEW.state_json,'$.rounds['||rr.key||'].matches['||m.key||'].games')='array'
 AND length(trim(json_extract(NEW.detail_json,'$.reason')))>0)
 ))
BEGIN SELECT RAISE(ABORT,'release private rotation courts first or use the revisioned scoring desk'); END;
-- One statement commits both the run and allocation and both audit triggers.
-- Corrections preserve the original completion timestamp and court placement.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_reserved_run_sync AFTER UPDATE ON wpu_rotation_drafts
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=OLD.event_id AND a.division_id=OLD.division_id AND a.active=1)
BEGIN
 UPDATE wpu_rotation_active_allocations
 SET revision=revision+1,actor_account_id=NEW.actor_account_id,
 booking_json=CASE NEW.action WHEN 'correct' THEN booking_json ELSE
 json_set(booking_json,'$['||(SELECT b.key FROM json_each(booking_json) b WHERE json_extract(b.value,'$.id')=json_extract(NEW.detail_json,'$.fixture'))||']',
 json_patch((SELECT b.value FROM json_each(booking_json) b WHERE json_extract(b.value,'$.id')=json_extract(NEW.detail_json,'$.fixture')),
 CASE NEW.action WHEN 'start' THEN json_object('status','playing')
 ELSE json_object('status','complete','finishedAt',json_extract(NEW.detail_json,'$.finishedAt')) END))
 END
 WHERE event_id=NEW.event_id AND division_id=NEW.division_id AND active=1 AND revision=json_extract(NEW.detail_json,'$.allocationRevision');
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'rotation allocation changed during scoring') END;
END;
