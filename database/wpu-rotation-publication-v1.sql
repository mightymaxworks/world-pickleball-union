-- Development only. Apply after private-roster and rotation-draft schemas.
-- Legacy roster publication stays identical except that rotation never creates
-- a fixed-pair registration row. This migration does not update existing rows.
DROP TRIGGER IF EXISTS wpu_private_roster_attach_on_publish;
CREATE TRIGGER wpu_private_roster_attach_on_publish AFTER UPDATE OF published_json ON wpu_studio_events
WHEN NEW.published_json IS NOT NULL
BEGIN
  INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone,paused)
  SELECT NEW.id,x.division_id,json_extract(d.value,'$.name'),
    CASE WHEN json_extract(d.value,'$.kind') IN ('mens-singles','womens-singles') THEN 'singles' ELSE json_extract(d.value,'$.kind') END,
    json_extract(d.value,'$.capacity'),0,0,'SGD','','',json(d.value),
    json_extract(NEW.published_json,'$.programme.date'),json_extract(NEW.published_json,'$.programme.venue'),
    json_extract(NEW.published_json,'$.programme.timezone'),1
  FROM wpu_event_external_rosters x JOIN json_each(NEW.published_json,'$.programme.divisions') d ON json_extract(d.value,'$.id')=x.division_id
  WHERE x.event_id=NEW.id AND json_extract(d.value,'$.kind')<>'rotational-doubles'
    AND NOT EXISTS(SELECT 1 FROM wpu_event_registration r WHERE r.event_id=x.event_id AND r.division_id=x.division_id);
END;

-- Permit only a final, complete, rotation-only snapshot or its explicit
-- withdrawal. Mixed-format publish remains blocked until integrated.
DROP TRIGGER IF EXISTS wpu_rotation_reserved_event;
CREATE TRIGGER wpu_rotation_reserved_event BEFORE UPDATE OF revision,draft_json,published_json,published_revision ON wpu_studio_events
WHEN EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=OLD.id AND a.active=1)
 AND (NEW.revision<>OLD.revision OR NEW.draft_json<>OLD.draft_json OR NEW.published_json IS NOT OLD.published_json OR NEW.published_revision IS NOT OLD.published_revision)
 AND NOT COALESCE((
 NEW.revision=OLD.revision AND NEW.draft_json=OLD.draft_json AND (
 (OLD.published_json IS NULL AND NEW.published_revision=OLD.revision
  AND json_extract(NEW.published_json,'$.rotationVerifiedVersion')=1
  AND json_array_length(OLD.draft_json,'$.divisions')>0
  AND json_array_length(NEW.published_json,'$.rotationResults')=json_array_length(OLD.draft_json,'$.divisions')
  AND NOT EXISTS(SELECT 1 FROM json_each(OLD.draft_json,'$.divisions') d
   WHERE json_extract(d.value,'$.kind') IS NOT 'rotational-doubles'
      OR NOT EXISTS(SELECT 1 FROM wpu_rotation_drafts r JOIN wpu_rotation_active_allocations a
       ON a.event_id=r.event_id AND a.division_id=r.division_id
       JOIN json_each(NEW.published_json,'$.rotationResults') p ON json_extract(p.value,'$.division')=r.division_id
       WHERE r.event_id=OLD.id AND r.division_id=json_extract(d.value,'$.id')
         AND r.event_revision=OLD.revision AND a.active=1
         AND r.revision=json_extract(p.value,'$.runRevision') AND a.revision=json_extract(p.value,'$.allocationRevision')
         AND NOT EXISTS(SELECT 1 FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'complete')
         AND NOT EXISTS(SELECT 1 FROM json_each(a.booking_json) b WHERE json_extract(b.value,'$.status') IS NOT 'complete'))))
 OR (json_extract(OLD.published_json,'$.rotationVerifiedVersion')=1 AND NEW.published_json IS NULL AND NEW.published_revision IS NULL)
 )),0)
BEGIN SELECT RAISE(ABORT,'release private rotation courts first'); END;

CREATE TRIGGER IF NOT EXISTS wpu_rotation_verified_run_lock BEFORE UPDATE ON wpu_rotation_drafts
WHEN EXISTS(SELECT 1 FROM wpu_studio_events e WHERE e.id=OLD.event_id AND json_extract(e.published_json,'$.rotationVerifiedVersion')=1)
BEGIN SELECT RAISE(ABORT,'withdraw verified rotation results before correction'); END;
