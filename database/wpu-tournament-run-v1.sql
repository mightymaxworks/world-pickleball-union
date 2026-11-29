-- One private, revisioned round-robin workspace per registered division.
CREATE TABLE wpu_tournament_runs (
  event_id TEXT NOT NULL,
  division_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  state_json TEXT NOT NULL CHECK(json_valid(state_json)),
  public_json TEXT CHECK(public_json IS NULL OR json_valid(public_json)),
  public_revision INTEGER CHECK(public_revision IS NULL OR public_revision<=revision),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  action TEXT NOT NULL CHECK(action IN ('check-in','lock','schedule','score','correct','publish')),
  detail_json TEXT NOT NULL CHECK(json_valid(detail_json)),
  PRIMARY KEY(event_id,division_id),
  FOREIGN KEY(event_id,division_id) REFERENCES wpu_event_registration(event_id,division_id),
  CHECK((public_json IS NULL)=(public_revision IS NULL))
);
CREATE TABLE wpu_tournament_run_audit (
  event_id TEXT NOT NULL,
  division_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  action TEXT NOT NULL,
  detail_json TEXT NOT NULL CHECK(json_valid(detail_json)),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(event_id,division_id,revision),
  FOREIGN KEY(event_id,division_id) REFERENCES wpu_tournament_runs(event_id,division_id)
);
CREATE TRIGGER wpu_tournament_audit_insert AFTER INSERT ON wpu_tournament_runs BEGIN
  INSERT INTO wpu_tournament_run_audit(event_id,division_id,revision,actor_account_id,action,detail_json)
  VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.actor_account_id,NEW.action,NEW.detail_json);
END;
CREATE TRIGGER wpu_tournament_audit_update AFTER UPDATE ON wpu_tournament_runs BEGIN
  INSERT INTO wpu_tournament_run_audit(event_id,division_id,revision,actor_account_id,action,detail_json)
  VALUES(NEW.event_id,NEW.division_id,NEW.revision,NEW.actor_account_id,NEW.action,NEW.detail_json);
END;
