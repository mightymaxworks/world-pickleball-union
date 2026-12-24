-- Additive V12c/V15c visual court calls. No existing event is enrolled.
CREATE TABLE wpu_event_call_notices (
 id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
 event_id TEXT NOT NULL REFERENCES wpu_player_inbox_scopes(event_id) ON DELETE CASCADE,
 division_id TEXT NOT NULL,
 fixture_id TEXT NOT NULL,
 code TEXT NOT NULL,
 day TEXT NOT NULL,
 court TEXT NOT NULL,
 scheduled_time TEXT NOT NULL,
 issuer TEXT NOT NULL REFERENCES wpu_accounts(id),
 recipients TEXT NOT NULL CHECK(json_valid(recipients)),
 issued_at INTEGER NOT NULL DEFAULT (unixepoch()),
 expires_at INTEGER NOT NULL DEFAULT (unixepoch()+600),
 UNIQUE(event_id,division_id,fixture_id,day,court,scheduled_time)
);
CREATE INDEX wpu_event_call_active ON wpu_event_call_notices(event_id,expires_at);
CREATE TABLE wpu_event_call_acks (
 call_id TEXT NOT NULL REFERENCES wpu_event_call_notices(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES wpu_accounts(id) ON DELETE CASCADE,
 acknowledged_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(call_id,account_id)
);
