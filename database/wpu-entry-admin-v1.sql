-- Audit organiser changes without deleting prior entry or Passport history.
CREATE TABLE wpu_entry_admin_audit (
 id TEXT PRIMARY KEY,
 entry_id TEXT NOT NULL REFERENCES wpu_event_entries(id),
 actor TEXT NOT NULL REFERENCES wpu_accounts(id),
 action TEXT NOT NULL CHECK(action IN ('withdraw-entry','replace-partner')),
 from_status TEXT NOT NULL,
 former_partner TEXT REFERENCES wpu_persons(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX wpu_entry_admin_history ON wpu_entry_admin_audit(entry_id,created_at);
