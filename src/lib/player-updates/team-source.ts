import {queryD1} from "../supporters-db.ts";
import {pilotEventSQL,isManagedPilotEvent} from "../events/tournament-test-event.ts";
import {isEventSlug} from "../events/model.ts";
import {matchDay} from "../tournaments/match-day.ts";

// Candidate selection is current verified roster ownership, not a supplied
// player or event ID. Retain the managed fictional-pilot fence; do not enroll
// ordinary events or read historical editions as membership evidence.
export const teamUpdateSourceSQL=`SELECT e.id,e.slug FROM wpu_accounts a
 JOIN wpu_player_profiles p ON p.person_id=a.person_id
 JOIN wpu_studio_events e ON e.published_json IS NOT NULL AND ${pilotEventSQL("e.id")}
 JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
 JOIN wpu_private_team_editions t ON t.event_id=e.id AND t.revision=(
  SELECT MAX(x.revision) FROM wpu_private_team_editions x WHERE x.event_id=e.id)
 WHERE a.id=? AND a.status='active' AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=a.id AND m.verified_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM json_each(t.state_json,'$.registration') team
  JOIN json_each(team.value,'$.members') member
  WHERE json_extract(member.value,'$.person')=a.person_id AND COALESCE(json_extract(member.value,'$.manual'),0)=0)
 ORDER BY e.id LIMIT 20`;

export async function playerTeamSchedules(account:string,eventSlug?:string){
 if(eventSlug!==undefined&&!isEventSlug(eventSlug))return [];
 const candidates=await queryD1(teamUpdateSourceSQL,[account]);
 const output:NonNullable<Awaited<ReturnType<typeof matchDay>>>[]=[];
 // Run sequentially to bound D1 work; matchDay rechecks account and fixture
 // membership, locked lineups, verified host, and fixture publication.
 for(const c of candidates){
  if(!isManagedPilotEvent(String(c.id))||!isEventSlug(c.slug)||eventSlug&&eventSlug!==c.slug)continue;
  const schedule=await matchDay({account,role:"player",event:String(c.id),requirePublishedFixtures:true});
  if(schedule?.slug===c.slug&&schedule.rows.length)output.push(schedule);
 }
 return output;
}
