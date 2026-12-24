-- V14a, no historical backfill. Published viewing links only for scoped fictional matches.
CREATE TABLE wpu_event_match_replays (
 event_id TEXT NOT NULL REFERENCES wpu_player_inbox_scopes(event_id) ON DELETE CASCADE,
 match_code TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 url TEXT NOT NULL,
 provider TEXT NOT NULL CHECK(provider IN ('youtube','bilibili','twitch')),
 published INTEGER NOT NULL CHECK(published IN (0,1)),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,match_code)
);