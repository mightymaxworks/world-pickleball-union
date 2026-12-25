-- Additive private draft storage only. No events, rewards, vouchers or
-- official sporting records are inserted or modified by this migration.
CREATE TABLE IF NOT EXISTS wpu_community_reward_programmes (
 id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES wpu_organisations(id),
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 revision INTEGER NOT NULL CHECK(revision>=1),
 policy_json TEXT NOT NULL CHECK(json_valid(policy_json) AND json_type(policy_json,'$.version')='integer' AND json_extract(policy_json,'$.version')=revision),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 created_at TEXT NOT NULL DEFAULT(datetime('now'))
);
CREATE TABLE IF NOT EXISTS wpu_community_reward_policy_editions (
 programme_id TEXT NOT NULL REFERENCES wpu_community_reward_programmes(id),
 version INTEGER NOT NULL CHECK(version>=1),
 policy_json TEXT NOT NULL CHECK(json_valid(policy_json) AND json_type(policy_json,'$.version')='integer' AND json_extract(policy_json,'$.version')=version),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 created_at TEXT NOT NULL DEFAULT(datetime('now')),
 PRIMARY KEY(programme_id,version)
);
CREATE TRIGGER IF NOT EXISTS wpu_reward_programme_created AFTER INSERT ON wpu_community_reward_programmes
BEGIN
 INSERT INTO wpu_community_reward_policy_editions(programme_id,version,policy_json,actor_account_id)
 VALUES(NEW.id,NEW.revision,NEW.policy_json,NEW.actor_account_id);
END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_programme_guard BEFORE UPDATE ON wpu_community_reward_programmes
WHEN NEW.id IS NOT OLD.id OR NEW.organisation_id IS NOT OLD.organisation_id OR NEW.revision<>OLD.revision+1
BEGIN SELECT RAISE(ABORT,'invalid programme revision'); END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_programme_revised AFTER UPDATE ON wpu_community_reward_programmes
BEGIN
 INSERT INTO wpu_community_reward_policy_editions(programme_id,version,policy_json,actor_account_id)
 VALUES(NEW.id,NEW.revision,NEW.policy_json,NEW.actor_account_id);
END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_policy_immutable BEFORE UPDATE ON wpu_community_reward_policy_editions
BEGIN SELECT RAISE(ABORT,'immutable policy edition'); END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_policy_no_delete BEFORE DELETE ON wpu_community_reward_policy_editions
BEGIN SELECT RAISE(ABORT,'immutable policy edition'); END;
CREATE TABLE IF NOT EXISTS wpu_community_reward_season_drafts (
 id TEXT PRIMARY KEY, programme_id TEXT NOT NULL,
 policy_version INTEGER NOT NULL,
 starts_on TEXT NOT NULL, ends_on TEXT NOT NULL,
 setup_json TEXT NOT NULL CHECK(json_valid(setup_json) AND json_extract(setup_json,'$.start')=starts_on AND json_extract(setup_json,'$.end')=ends_on),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 created_at TEXT NOT NULL DEFAULT(datetime('now')),
 FOREIGN KEY(programme_id,policy_version) REFERENCES wpu_community_reward_policy_editions(programme_id,version),
 CHECK(starts_on<=ends_on)
);
CREATE TRIGGER IF NOT EXISTS wpu_reward_season_no_overlap BEFORE INSERT ON wpu_community_reward_season_drafts
WHEN EXISTS(SELECT 1 FROM wpu_community_reward_season_drafts s WHERE s.programme_id=NEW.programme_id AND s.starts_on<=NEW.ends_on AND s.ends_on>=NEW.starts_on)
BEGIN SELECT RAISE(ABORT,'overlapping season'); END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_season_immutable BEFORE UPDATE ON wpu_community_reward_season_drafts
BEGIN SELECT RAISE(ABORT,'immutable season draft'); END;
CREATE INDEX IF NOT EXISTS wpu_reward_programme_org ON wpu_community_reward_programmes(organisation_id);
CREATE INDEX IF NOT EXISTS wpu_reward_season_programme ON wpu_community_reward_season_drafts(programme_id,starts_on);
