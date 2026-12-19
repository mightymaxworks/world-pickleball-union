-- Waypoint appearance choices are separate from the private Passport identity.
-- Additive, idempotent, does not update existing registrations or sporting records.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS wpu_player_appearance (
  person_id TEXT PRIMARY KEY REFERENCES wpu_player_profiles(person_id) ON DELETE CASCADE,
  avatar_choice INTEGER CHECK(avatar_choice IS NULL OR avatar_choice IN (1,2,3,4)),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
