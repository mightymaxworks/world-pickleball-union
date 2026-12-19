-- Additive intake ledger. Intake never mutates a sporting result or publication.
CREATE TABLE IF NOT EXISTS wpu_score_review_requests (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  division_id TEXT NOT NULL,
  match_id TEXT NOT NULL,
  source_revision INTEGER NOT NULL CHECK(source_revision>0),
  public_revision INTEGER CHECK(public_revision IS NULL OR public_revision<=source_revision),
  actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
  proposal_digest TEXT NOT NULL,
  detail_json TEXT NOT NULL CHECK(json_valid(detail_json)),
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(event_id,division_id,match_id,source_revision,proposal_digest),
  FOREIGN KEY(event_id,division_id) REFERENCES wpu_tournament_runs(event_id,division_id)
);
CREATE INDEX IF NOT EXISTS wpu_score_review_division ON wpu_score_review_requests(event_id,division_id,submitted_at DESC);
