-- Development-only append-only receipts. No real event, wallet, voucher,
-- profile, ranking or existing tournament record may be changed by this schema.
CREATE TABLE IF NOT EXISTS wpu_community_reward_fictional_receipts (
 season_id TEXT NOT NULL REFERENCES wpu_community_reward_season_drafts(id),
 event_key TEXT NOT NULL CHECK(length(event_key) BETWEEN 11 AND 128 AND substr(event_key,1,10)='fictional:'),
 edition INTEGER NOT NULL CHECK(edition BETWEEN 1 AND 10000),
 policy_version INTEGER NOT NULL CHECK(policy_version>=1),
 digest TEXT NOT NULL UNIQUE CHECK(length(digest)=64),
 previous_digest TEXT CHECK(previous_digest IS NULL OR length(previous_digest)=64),
 receipt_json TEXT NOT NULL CHECK(json_valid(receipt_json) AND length(CAST(receipt_json AS BLOB))<=500000),
 actor_account_id TEXT NOT NULL REFERENCES wpu_accounts(id),
 created_at TEXT NOT NULL DEFAULT(datetime('now')),
 PRIMARY KEY(season_id,event_key,edition),
 CHECK(COALESCE(json_extract(receipt_json,'$.scope.season')=season_id AND
  json_extract(receipt_json,'$.scope.event')=event_key AND json_extract(receipt_json,'$.edition')=edition AND
  json_extract(receipt_json,'$.policyVersion')=policy_version AND json_extract(receipt_json,'$.digest')=digest AND
  json_extract(receipt_json,'$.previousDigest') IS previous_digest AND
  json_type(receipt_json,'$.awards')='array' AND json_type(receipt_json,'$.deltas')='array' AND
  json_type(receipt_json,'$.releaseEligible')='false',0))
);
CREATE TRIGGER IF NOT EXISTS wpu_reward_fictional_receipt_chain BEFORE INSERT ON wpu_community_reward_fictional_receipts
WHEN NOT EXISTS(SELECT 1 FROM wpu_community_reward_season_drafts s WHERE s.id=NEW.season_id
  AND s.policy_version=NEW.policy_version AND s.programme_id=json_extract(NEW.receipt_json,'$.scope.programme'))
 OR NEW.edition<>COALESCE((SELECT max(r.edition)+1 FROM wpu_community_reward_fictional_receipts r WHERE r.season_id=NEW.season_id AND r.event_key=NEW.event_key),1)
 OR NEW.previous_digest IS NOT (SELECT r.digest FROM wpu_community_reward_fictional_receipts r WHERE r.season_id=NEW.season_id AND r.event_key=NEW.event_key ORDER BY r.edition DESC LIMIT 1)
 OR EXISTS(SELECT 1 FROM json_each(NEW.receipt_json,'$.awards') a WHERE
  json_type(a.value,'$.playerId') IS NOT 'text' OR substr(json_extract(a.value,'$.playerId'),1,10) IS NOT 'fictional:' OR
  json_type(a.value,'$.seasonPoints') IS NOT 'integer' OR json_extract(a.value,'$.seasonPoints')<0 OR
  json_type(a.value,'$.walletPoints') IS NOT 'integer' OR json_extract(a.value,'$.walletPoints')<0)
BEGIN SELECT RAISE(ABORT,'invalid fictional award chain'); END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_fictional_receipt_immutable BEFORE UPDATE ON wpu_community_reward_fictional_receipts
BEGIN SELECT RAISE(ABORT,'immutable fictional award receipt'); END;
CREATE TRIGGER IF NOT EXISTS wpu_reward_fictional_receipt_no_delete BEFORE DELETE ON wpu_community_reward_fictional_receipts
BEGIN SELECT RAISE(ABORT,'immutable fictional award receipt'); END;
