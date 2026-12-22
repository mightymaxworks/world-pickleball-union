-- C9D mixed programme activation gate. After the division publication ledger.
-- No backfill. The ordinary event publication path still owns programme and
-- registration records; the separate rotation edition service owns results.
-- Existing reservation/event lock is intentionally retained. A mixed event
-- can be planned privately, then publish its programme before active rotation
-- court reservations/start. Already-active unstarted reservations must first
-- be released; started private rotations stay private in this candidate.
CREATE TRIGGER IF NOT EXISTS wpu_rotation_mixed_programme_guard BEFORE UPDATE OF published_json,published_revision ON wpu_studio_events
WHEN NEW.published_json IS NOT OLD.published_json AND json_extract(NEW.published_json,'$.mixedRotationProgrammeVersion')=1
 AND NOT COALESCE((NEW.published_revision=NEW.revision
  AND json_extract(NEW.published_json,'$.rotationVerifiedVersion') IS NULL
  AND json_extract(NEW.published_json,'$.rotationResults') IS NULL
  AND json_extract(NEW.published_json,'$.programme.title') IS json_extract(NEW.draft_json,'$.title')
  AND json_extract(NEW.published_json,'$.programme.date') IS json_extract(NEW.draft_json,'$.date')
  AND json_extract(NEW.published_json,'$.programme.venue') IS json_extract(NEW.draft_json,'$.venue')
  AND json_extract(NEW.published_json,'$.programme.timezone') IS json_extract(NEW.draft_json,'$.timezone')
  AND json_array_length(NEW.published_json,'$.programme.divisions')=json_array_length(NEW.draft_json,'$.divisions')
  AND EXISTS(SELECT 1 FROM json_each(NEW.draft_json,'$.divisions') d WHERE json_extract(d.value,'$.kind')='rotational-doubles')
  AND EXISTS(SELECT 1 FROM json_each(NEW.draft_json,'$.divisions') d WHERE json_extract(d.value,'$.kind')<>'rotational-doubles')
  AND NOT EXISTS(SELECT 1 FROM json_each(NEW.draft_json,'$.divisions') d WHERE
    (SELECT count(*) FROM json_each(NEW.published_json,'$.programme.divisions') p WHERE json_extract(d.value,'$.id')=json_extract(p.value,'$.id')
     AND NOT EXISTS(SELECT 1 FROM json_each(d.value) k WHERE json_extract(p.value,'$.'||k.key) IS NOT json_extract(d.value,'$.'||k.key))
     AND NOT EXISTS(SELECT 1 FROM json_each(p.value) k WHERE json_type(d.value,'$.'||k.key) IS NULL))<>1)
  AND NOT EXISTS(SELECT 1 FROM json_each(NEW.published_json) k WHERE k.key NOT IN ('organiser','programme','sanctionPolicy','mixedRotationProgrammeVersion'))
 ),0)
BEGIN SELECT RAISE(ABORT,'mixed rotation programme changed'); END;
