-- Private scheduling simulations are independent of the event and public revisions.
CREATE TABLE wpu_event_schedule_drafts (
  event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK(revision >= 1),
  plan_json TEXT NOT NULL CHECK(json_valid(plan_json)),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
