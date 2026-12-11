-- Additive. No event is published, no submissions are approved and no match access is granted.
CREATE TABLE wpu_community_listings (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES wpu_accounts(id),
 title TEXT NOT NULL, event_date TEXT NOT NULL, venue TEXT NOT NULL, event_type TEXT NOT NULL,
 website TEXT NOT NULL, registration_open INTEGER NOT NULL CHECK(registration_open IN (0,1)),
 state TEXT NOT NULL CHECK(state IN ('pending','approved','declined','cancelled')),
 revision INTEGER NOT NULL DEFAULT 1, reviewer TEXT REFERENCES wpu_accounts(id), review_note TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX wpu_community_calendar ON wpu_community_listings(state,event_date,id);
CREATE TABLE wpu_public_event_presentation (
 event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id), actor TEXT NOT NULL REFERENCES wpu_accounts(id),
 draft_cover TEXT, draft_source TEXT, draft_recruit INTEGER NOT NULL DEFAULT 0 CHECK(draft_recruit IN (0,1)),
 public_cover TEXT, public_source TEXT, public_recruit INTEGER NOT NULL DEFAULT 0 CHECK(public_recruit IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1, public_revision INTEGER
);
CREATE TABLE wpu_official_applications (
 account_id TEXT PRIMARY KEY REFERENCES wpu_accounts(id), pathway TEXT NOT NULL CHECK(pathway IN ('new','accredited')),
 requested_role TEXT NOT NULL CHECK(requested_role IN ('score-reporter','referee')), experience TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','declined')),
 credential TEXT CHECK(credential IN ('score-reporter','referee')), reviewer TEXT REFERENCES wpu_accounts(id), review_note TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ((state='approved')=(credential IS NOT NULL))
);
CREATE TABLE wpu_official_event_interest (
 event_id TEXT NOT NULL REFERENCES wpu_studio_events(id), account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(event_id,account_id)
);
