-- Additive, no backfill. Apply only after the player appearance v2 schema.
-- Public sporting visibility is independent of organiser search and results consent.
CREATE TABLE IF NOT EXISTS wpu_sporting_visibility (
  person_id TEXT PRIMARY KEY REFERENCES wpu_player_profiles(person_id) ON DELETE CASCADE,
  profile_public INTEGER NOT NULL DEFAULT 0 CHECK(profile_public IN (0,1)),
  public_key TEXT UNIQUE CHECK(public_key IS NULL OR length(public_key)=36),
  photo_version TEXT CHECK(photo_version IS NULL OR length(photo_version)=36),
  source TEXT NOT NULL CHECK(source IN ('explicit','onboarding-default')),
  notice_version TEXT CHECK(notice_version IS NULL OR notice_version='sporting-profile-v1'),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK((profile_public=1)=(public_key IS NOT NULL)),
  CHECK(profile_public=1 OR photo_version IS NULL)
);

