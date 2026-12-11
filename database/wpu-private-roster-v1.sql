-- Store organiser lists privately until the division is published.
-- Reuse the original roster and prevent Passport signup for the same division.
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
END;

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
  WHERE x.event_id=NEW.id AND NOT EXISTS(SELECT 1 FROM wpu_event_registration r WHERE r.event_id=x.event_id AND r.division_id=x.division_id);
END;

DROP TRIGGER wpu_external_roster_keep_published;
CREATE TRIGGER wpu_external_roster_keep_published BEFORE UPDATE OF published_json ON wpu_studio_events
WHEN NEW.published_json IS NULL AND EXISTS(
  SELECT 1 FROM wpu_event_external_rosters x JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
  WHERE x.event_id=OLD.id AND r.closes_at=0)
  AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'imported roster locks published division rules'); END;
