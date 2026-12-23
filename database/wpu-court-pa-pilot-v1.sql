-- Dedicated fictional PA sessions; no tournament, standings or player data writes.
CREATE TABLE wpu_court_pa_pilot (
  owner_account_id TEXT PRIMARY KEY REFERENCES wpu_accounts(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  state_json TEXT NOT NULL CHECK (json_valid(state_json)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
) STRICT;
