-- One entry method per division. Existing registrations and rosters are not changed.
DROP TRIGGER wpu_external_roster_no_mixed_registration;
CREATE TRIGGER wpu_external_roster_no_mixed_registration BEFORE INSERT ON wpu_event_registration
WHEN NEW.closes_at>0 AND EXISTS(
  SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=NEW.event_id AND x.division_id=NEW.division_id
)
BEGIN SELECT RAISE(ABORT,'division uses external roster'); END;
CREATE TRIGGER wpu_external_roster_mode_update BEFORE UPDATE OF closes_at ON wpu_event_registration
WHEN NEW.closes_at>0 AND EXISTS(
  SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=NEW.event_id AND x.division_id=NEW.division_id
)
BEGIN SELECT RAISE(ABORT,'division uses external roster'); END;
