-- Extend the synthetic registration to category-aware singles and protect
-- roster edits at the database boundary once its Live draw is locked.
DROP TRIGGER wpu_external_roster_attach;
CREATE TRIGGER wpu_external_roster_attach AFTER INSERT ON wpu_event_external_rosters
BEGIN
  INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone,paused)
  SELECT e.id,NEW.division_id,json_extract(d.value,'$.name'),
    CASE WHEN json_extract(d.value,'$.kind') IN ('mens-singles','womens-singles') THEN 'singles' ELSE json_extract(d.value,'$.kind') END,
    json_extract(d.value,'$.capacity'),0,0,'SGD','','',json(d.value),
    json_extract(e.published_json,'$.programme.date'),json_extract(e.published_json,'$.programme.venue'),
    json_extract(e.published_json,'$.programme.timezone'),1
  FROM wpu_studio_events e JOIN json_each(e.published_json,'$.programme.divisions') d
  WHERE e.id=NEW.event_id AND e.revision=NEW.event_revision AND e.revision=e.published_revision AND json_extract(d.value,'$.id')=NEW.division_id;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'published division changed') END;
END;
CREATE TRIGGER wpu_external_roster_edit_before_lock BEFORE UPDATE ON wpu_event_external_rosters
WHEN EXISTS(SELECT 1 FROM wpu_tournament_runs x WHERE x.event_id=OLD.event_id AND x.division_id=OLD.division_id AND json_array_length(x.state_json,'$.pairs')>0)
BEGIN SELECT RAISE(ABORT,'external roster is locked'); END;
