-- V13a: only future fictional inbox-enrolled events, no historical backfill.
CREATE TABLE wpu_event_court_media (
 event_id TEXT NOT NULL REFERENCES wpu_player_inbox_scopes(event_id) ON DELETE CASCADE,
 court_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 url TEXT NOT NULL,
 provider TEXT NOT NULL CHECK(provider IN ('youtube','bilibili','twitch')),
 published INTEGER NOT NULL CHECK(published IN (0,1)),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,court_id)
);
