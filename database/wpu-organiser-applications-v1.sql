-- Scope the first self-serve cohort by a verified Passport invitation.
CREATE TABLE wpu_organiser_pilot_invites (
 account_id TEXT PRIMARY KEY REFERENCES wpu_accounts(id),
 invited_by TEXT NOT NULL REFERENCES wpu_accounts(id),
 invited_at TEXT NOT NULL DEFAULT (datetime('now')),
 revoked_at TEXT
);
CREATE TABLE wpu_organiser_applications (
 account_id TEXT PRIMARY KEY REFERENCES wpu_accounts(id),
 revision INTEGER NOT NULL CHECK(revision>0),
 state TEXT NOT NULL CHECK(state IN ('requested','changes','approved','declined')),
 organiser_kind TEXT NOT NULL CHECK(organiser_kind IN ('individual','organisation')),
 organiser_name TEXT NOT NULL,
 proposal TEXT NOT NULL,
 enquiry_id TEXT UNIQUE REFERENCES wpu_inquiries(id),
 reviewer_id TEXT REFERENCES wpu_accounts(id),
 decision_note TEXT,
 organisation_id TEXT UNIQUE,
 updated_at TEXT NOT NULL DEFAULT (datetime('now')),
 CHECK((state='approved')=(organisation_id IS NOT NULL)),
 CHECK((state='requested')=(reviewer_id IS NULL AND decision_note IS NULL))
);
CREATE INDEX wpu_organiser_apps_pending ON wpu_organiser_applications(state,updated_at);
CREATE TABLE wpu_organiser_application_audit (
 account_id TEXT NOT NULL REFERENCES wpu_organiser_applications(account_id),
 revision INTEGER NOT NULL,
 state TEXT NOT NULL,
 actor TEXT NOT NULL REFERENCES wpu_accounts(id),
 note TEXT,
 at TEXT NOT NULL DEFAULT (datetime('now')),
 PRIMARY KEY(account_id,revision)
);
CREATE TRIGGER wpu_organiser_app_created AFTER INSERT ON wpu_organiser_applications
BEGIN
 INSERT INTO wpu_organiser_application_audit(account_id,revision,state,actor,note)
 VALUES(NEW.account_id,NEW.revision,NEW.state,NEW.account_id,NULL);
END;
CREATE TRIGGER wpu_organiser_app_updated AFTER UPDATE ON wpu_organiser_applications
BEGIN
 INSERT INTO wpu_organiser_application_audit(account_id,revision,state,actor,note)
 VALUES(NEW.account_id,NEW.revision,NEW.state,coalesce(NEW.reviewer_id,NEW.account_id),NEW.decision_note);
END;
