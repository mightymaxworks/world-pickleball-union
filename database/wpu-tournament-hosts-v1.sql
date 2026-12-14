-- Opt-in first-host review. Creating a private application grants no organising role.
CREATE TABLE wpu_tournament_hosts (
  account_id TEXT PRIMARY KEY REFERENCES wpu_accounts(id),
  revision INTEGER NOT NULL CHECK(revision>0),
  organiser_name TEXT NOT NULL,
  draft_json TEXT NOT NULL CHECK(json_valid(draft_json)),
  state TEXT NOT NULL CHECK(state IN ('draft','requested','changes','approved')),
  requested_at TEXT,
  decision_note TEXT,
  reviewer_id TEXT REFERENCES wpu_accounts(id),
  organisation_id TEXT,
  event_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK((state='approved')=(event_id IS NOT NULL AND organisation_id IS NOT NULL))
);
CREATE INDEX wpu_host_pending ON wpu_tournament_hosts(state,requested_at);
CREATE TABLE wpu_tournament_host_audit (
  account_id TEXT NOT NULL REFERENCES wpu_tournament_hosts(account_id),
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  actor TEXT NOT NULL REFERENCES wpu_accounts(id),
  reason TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(account_id,revision)
);
CREATE TRIGGER wpu_host_created AFTER INSERT ON wpu_tournament_hosts
BEGIN
  INSERT INTO wpu_tournament_host_audit(account_id,revision,state,actor,reason)
  VALUES(NEW.account_id,NEW.revision,NEW.state,coalesce(NEW.reviewer_id,NEW.account_id),NEW.decision_note);
END;
CREATE TRIGGER wpu_host_updated AFTER UPDATE ON wpu_tournament_hosts
BEGIN
  INSERT INTO wpu_tournament_host_audit(account_id,revision,state,actor,reason)
  VALUES(NEW.account_id,NEW.revision,NEW.state,coalesce(NEW.reviewer_id,NEW.account_id),NEW.decision_note);
END;
