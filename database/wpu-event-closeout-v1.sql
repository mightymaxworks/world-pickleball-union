-- A sign-off is an internal receipt. It never changes public results or ranking points.
CREATE TABLE wpu_event_closeouts (
  event_id TEXT NOT NULL REFERENCES wpu_studio_events(id),
  edition INTEGER NOT NULL CHECK(edition>0),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  basis_json TEXT NOT NULL CHECK(json_valid(basis_json) AND json_type(basis_json,'$.divisions')='array'),
  signed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(event_id,edition)
);
CREATE TRIGGER wpu_event_closeout_no_update BEFORE UPDATE ON wpu_event_closeouts
BEGIN SELECT RAISE(ABORT,'event sign-off receipts are append-only'); END;
CREATE TRIGGER wpu_event_closeout_no_delete BEFORE DELETE ON wpu_event_closeouts
BEGIN SELECT RAISE(ABORT,'event sign-off receipts are append-only'); END;
