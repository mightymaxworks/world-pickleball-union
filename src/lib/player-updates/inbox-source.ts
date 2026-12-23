import {queryD1} from "../supporters-db.ts";
import {scheduleStageSQL} from "../scheduling/publication-policy.ts";

// Recheck present ownership and publication on every GET and receipt write.
// A stored recipient alone never authorises access. No arbitrary event/player
// identifiers or raw tournament state are returned to the caller.
const scope=`FROM wpu_player_inbox_notices n
 JOIN wpu_accounts a ON a.person_id=n.person_id AND a.status='active'
 JOIN wpu_player_profiles pp ON pp.person_id=a.person_id
 JOIN wpu_player_inbox_scopes s ON s.event_id=n.event_id
 JOIN wpu_event_entries t ON t.id=n.entry_id AND t.event_id=n.event_id AND t.division_id=n.division_id
  AND (t.lead_id=a.person_id OR t.partner_id=a.person_id)
 JOIN wpu_studio_events e ON e.id=n.event_id AND e.published_json IS NOT NULL
 JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
 LEFT JOIN wpu_event_schedule_drafts d ON d.event_id=e.id
 LEFT JOIN wpu_tournament_runs x ON x.event_id=n.event_id AND x.division_id=n.division_id
 WHERE a.id=? AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=a.id AND m.verified_at IS NOT NULL)
 AND (n.kind<>'schedule-changed' OR (t.status='confirmed' AND ${scheduleStageSQL("e.draft_json","d.plan_json")}='fixtures'))
 AND (n.kind NOT IN ('results','results-corrected') OR (t.status='confirmed' AND x.public_json IS NOT NULL AND x.public_revision>=n.source_revision))`;
const topic=(name:string)=>`CASE WHEN ${name}.kind IN ('results','results-corrected') THEN 'result' WHEN ${name}.kind='schedule-changed' THEN 'schedule' ELSE 'entry' END`;
export const inboxReadSQL=`SELECT n.id,n.kind,n.occurred_at,e.id AS event_id,e.slug,e.published_json,n.division_id,
 EXISTS(SELECT 1 FROM wpu_player_inbox_receipts r WHERE r.account_id=a.id AND r.notice_id=n.id) AS read,
 (EXISTS(SELECT 1 FROM wpu_player_inbox_notices newer WHERE newer.entry_id=n.entry_id AND newer.person_id=n.person_id AND newer.sequence>n.sequence
   AND ${topic("newer")}=${topic("n")}) OR
  (${topic("n")}='entry' AND (t.status<>n.kind OR (n.kind IN ('invited','offered','ready') AND t.hold_until IS NOT NULL AND t.hold_until<=unixepoch()))) OR
  (${topic("n")}='result' AND x.public_revision>n.source_revision)) AS previous
 ${scope} ORDER BY n.sequence DESC LIMIT 50`;
export const inboxReceiptSQL=`INSERT INTO wpu_player_inbox_receipts(account_id,notice_id)
 SELECT a.id,n.id ${scope} AND n.id=?
 ON CONFLICT(account_id,notice_id) DO UPDATE SET read_at=wpu_player_inbox_receipts.read_at RETURNING notice_id`;
export async function inboxReady(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_player_inbox_scopes','wpu_player_inbox_notices','wpu_player_inbox_receipts')");
 return r?.n===3;
}
export const inboxRows=(account:string)=>queryD1(inboxReadSQL,[account]);
export async function markInboxRead(account:string,id:string){
 return (await queryD1(inboxReceiptSQL,[account,id])).length===1;
}
