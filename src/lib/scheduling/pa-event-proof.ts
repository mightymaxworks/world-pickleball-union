import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {acceptanceEventIds,finalAcceptanceDraftId,firstEndToEndAcceptanceId,isManagedPilotEvent} from "../events/tournament-test-event.ts";

// V12c foundation only. A fresh fixture must be provisioned and explicitly
// configured by immutable ID before any dispatch route can be wired to this.
export function paDispatchFixtureAllowed(event:string,configured:string|undefined){
  return !!configured&&event===configured&&isManagedPilotEvent(event)&&
    event!==finalAcceptanceDraftId&&event!==firstEndToEndAcceptanceId&&
    !acceptanceEventIds().includes(event);
}

// All subqueries are correlated to the same event. This expression is used
// inside a single D1 statement, including a future INSERT/UPDATE WHERE guard.
// Never return this proof to a client or persist it in an announcement receipt:
// the roster and official identity keys are server-only.
export const paEventProofSQL=`json_array(
  e.id,e.organisation_id,e.slug,e.revision,e.published_revision,
  (SELECT p.revision FROM wpu_event_schedule_drafts p WHERE p.event_id=e.id),
  (SELECT json_group_array(json_array(division_id,revision,public_revision)) FROM
    (SELECT division_id,revision,public_revision FROM wpu_tournament_runs WHERE event_id=e.id ORDER BY division_id)),
  (SELECT json_group_array(json_array(division_id,kind,event_date,time_zone,fee_minor,paused,closes_at)) FROM
    (SELECT division_id,kind,event_date,time_zone,fee_minor,paused,closes_at FROM wpu_event_registration WHERE event_id=e.id ORDER BY division_id)),
  (SELECT json_group_array(json_array(id,division_id,lead_id,partner_id,status)) FROM
    (SELECT id,division_id,lead_id,partner_id,status FROM wpu_event_entries WHERE event_id=e.id ORDER BY id)),
  (SELECT json_group_array(json_array(division_id,event_revision,receipt)) FROM
    (SELECT division_id,event_revision,receipt FROM wpu_event_external_rosters WHERE event_id=e.id ORDER BY division_id)),
  (SELECT json_group_array(json_array(division_id,entry_id,player_key,person)) FROM
    (SELECT x.division_id,json_extract(entry.value,'$.id') entry_id,json_extract(p.value,'$.key') player_key,json_extract(p.value,'$.passport.person') person
    FROM wpu_event_external_rosters x,json_each(x.entries_json) entry,json_each(entry.value,'$.players') p
    WHERE x.event_id=e.id ORDER BY x.division_id,entry_id,player_key)),
  (SELECT json_array(draw_check,courts_check,score_check,confirmed_basis,confirmed_at)
    FROM wpu_event_launch_readiness WHERE event_id=e.id),
  (SELECT coalesce(max(revision),0) FROM wpu_private_team_editions WHERE event_id=e.id),
  (SELECT json_group_array(json_array(division_id,revision,active)) FROM
    (SELECT division_id,revision,active FROM wpu_rotation_active_allocations WHERE event_id=e.id ORDER BY division_id)),
  (SELECT json_group_array(json_array(id,person_id,status)) FROM
    (SELECT a.id,a.person_id,a.status FROM wpu_accounts a WHERE a.id IN (
      SELECT json_extract(m.value,'$.official.account')
      FROM wpu_tournament_runs x,json_each(x.state_json,'$.matches') m WHERE x.event_id=e.id
      UNION
      SELECT json_extract(line.value,'$.assigned.account')
      FROM wpu_private_team_editions t,json_each(t.state_json,'$.tournament.fixtures') f,json_each(f.value,'$.state.officiating') line
      WHERE t.event_id=e.id AND t.revision=(SELECT max(revision) FROM wpu_private_team_editions WHERE event_id=e.id)
    ) ORDER BY a.id)),
  (SELECT json_group_array(json_array(account_id,revision,state)) FROM
    (SELECT account_id,revision,state FROM wpu_tournament_hosts WHERE organisation_id=e.organisation_id ORDER BY account_id))
)`;

export const paEventProofScope=`e.published_json IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)
  AND ${organiserPredicate("e.organisation_id")}`;

const boundedProof=(value:unknown):value is string=>typeof value==="string"&&
  value.length>0&&new TextEncoder().encode(value).length<=64_000;

/** Capture before the review; compare the same proof AFTER the review and in
 * the atomic claim/begin statement. Missing tables, oversize data, changed
 * identity/launch/publication or revoked access fail closed. This is not by
 * itself a readiness judgement, nor a permission to announce. */
export async function readPaEventProof(account:string,event:string,configured:string|undefined){
  if(!paDispatchFixtureAllowed(event,configured))return null;
  try{
    const [row]=await queryD1(`SELECT ${paEventProofSQL} AS proof FROM wpu_studio_events e
      WHERE e.id=? AND ${paEventProofScope}`,[event,account]);
    return boundedProof(row?.proof)?row.proof:null;
  }catch{return null;}
}
