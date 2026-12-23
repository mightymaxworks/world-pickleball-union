-- Single installation-wide paid fictional diagnostic allowance.
-- No event, person, audio, URL, token or prompt is persisted.
CREATE TABLE wpu_pa_voice_probe (
  probe_key TEXT PRIMARY KEY CHECK(probe_key='mandarin-v1'),
  status TEXT NOT NULL CHECK(status IN ('reserved','audio','origin-unapproved','invalid-response','unavailable')),
  reserved_at INTEGER NOT NULL DEFAULT (unixepoch()),
  completed_at INTEGER
) STRICT;
