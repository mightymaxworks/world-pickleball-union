-- Private tournament pilot. It never changes the public event, entry or ranking tables.
-- One immutable snapshot per accepted command. The revision primary key also protects concurrent writes.
CREATE TABLE wpu_private_team_editions (
  event_id TEXT NOT NULL REFERENCES wpu_studio_events(id),
  revision INTEGER NOT NULL CHECK(revision>=1),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  action TEXT NOT NULL,
  state_json TEXT NOT NULL CHECK(json_valid(state_json)),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(event_id,revision)
);
CREATE TRIGGER wpu_private_team_editions_no_update BEFORE UPDATE ON wpu_private_team_editions BEGIN
  SELECT RAISE(ABORT,'Private tournament history is append-only');
END;
CREATE TRIGGER wpu_private_team_editions_no_delete BEFORE DELETE ON wpu_private_team_editions BEGIN
  SELECT RAISE(ABORT,'Private tournament history is append-only');
END;
