-- Additive storage for expanded illustration choices and explicitly uploaded
-- private player photos. The v1 preference is a read fallback, never rewritten.
CREATE TABLE IF NOT EXISTS wpu_player_appearance_v2 (
  person_id TEXT PRIMARY KEY REFERENCES wpu_player_profiles(person_id) ON DELETE CASCADE,
  avatar_choice INTEGER CHECK(avatar_choice IS NULL OR avatar_choice IN (1,2,3,4,5,6,7,8,9,10,11,12)),
  photo_jpeg TEXT CHECK(photo_jpeg IS NULL OR (length(photo_jpeg) BETWEEN 4 AND 131072 AND length(photo_jpeg)%4=0)),
  photo_version TEXT CHECK(photo_version IS NULL OR length(photo_version)=36),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK((photo_jpeg IS NULL)=(photo_version IS NULL)),
  CHECK(photo_jpeg IS NULL OR avatar_choice IS NULL)
);
