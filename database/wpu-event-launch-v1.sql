-- Additive organiser-only rehearsal checkpoint. No rehearsal results or player data are copied.
CREATE TABLE wpu_event_launch_readiness (
  event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id),
  draw_check TEXT,
  courts_check TEXT,
  score_check TEXT,
  confirmed_basis TEXT,
  confirmed_at TEXT,
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  CHECK((confirmed_basis IS NULL) = (confirmed_at IS NULL))
);
