import { randomUUID } from "node:crypto";
import { isTournamentTestEvent } from "../events/tournament-test-event.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { parseDraft } from "../events/model.ts";
import { liveCourtRevisionGuard } from "../scheduling/shared-court-service.ts";
import { loadSchedule } from "../scheduling/service.ts";
import { defaultRule, timeText } from "../scheduling/planner.ts";
import { divisionBookings, sharedCourtIssue, teamBookings } from "../scheduling/shared-courts.ts";
import { batchD1, queryD1 } from "../supporters-db.ts";
import { suggestLineup } from "../team-events/fixture.ts";
import { deserializePrivateRun,runCommand,serializePrivateRun } from "../team-events/private-run.ts";
import { circleDraw,type RunState } from "./round-robin.ts";

const fail=(status:number,error:string)=>({ok:false as const,status,error});
const sharedName="Test Cross-Division Player";

/** One-shot fixture setup for a published Harbour acceptance workspace.
 * No user-provided fixture data, credentials or identities enter this action. */
export async function seedHarbourCourts(account:string,event:string,confirmed:unknown){
  if(!isTournamentTestEvent(event))return fail(404,"Court fixtures are not available for this event.");
  if(confirmed!==true)return fail(422,"Confirm that Harbour is ready for fictional matches.");
  const [row]=await queryD1(`SELECT e.revision,e.published_revision,e.published_json,p.revision AS team_revision,p.state_json,
    EXISTS (SELECT 1 FROM wpu_event_registration WHERE event_id=e.id) AS registered,
    EXISTS (SELECT 1 FROM wpu_event_registration_setup WHERE event_id=e.id) AS setup,
    EXISTS (SELECT 1 FROM wpu_event_external_rosters WHERE event_id=e.id) AS external,
    EXISTS (SELECT 1 FROM wpu_tournament_runs WHERE event_id=e.id) AS live
    FROM wpu_studio_events e LEFT JOIN wpu_private_team_editions p ON p.event_id=e.id
    AND p.revision=(SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id)
    WHERE e.id=? AND ${organiserPredicate("e.organisation_id")}`,[event,account]);
  if(!row)return fail(404,"Court fixtures are not available for this event.");
  if(!row.published_json||row.published_revision!==row.revision)return fail(409,"Publish Harbour’s current test programme first.");
  const draft=parseDraft(JSON.parse(String(row.published_json)).programme);
  if(!draft?.title.startsWith("[WPU TEST] Harbour"))return fail(404,"Court fixtures are not available for this event.");
  if(row.registered||row.setup||row.external||row.live||!row.state_json)
    return fail(409,"This needs a saved fictional team roster and empty singles and doubles divisions. Nothing was replaced.");
  const singles=draft.divisions.find(d=>d.kind==="singles"),doubles=draft.divisions.find(d=>d.kind==="doubles");
  if(draft.divisions.length!==3||!draft.divisions.some(d=>d.kind==="team")||!singles||!doubles||
    [singles,doubles].some(d=>d.format!=="round-robin"||d.entry.mode!=="open"||(d.capacity??0)<3))
    return fail(409,"Harbour needs one open round-robin singles division, one open round-robin doubles division, and one team division.");

  const day=new Intl.DateTimeFormat("en-CA",{timeZone:draft.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  if(draft.date<=day)return fail(409,"Choose a future Harbour test date, then publish that edit first.");
  const workspace=await loadSchedule(account,event);
  if(!workspace||workspace.eventRevision!==Number(row.revision))return fail(409,"Reload after saving the event.");
  const plan=structuredClone(workspace.book.plans[0]);
  if(!workspace.revision)plan.rules=[singles,doubles].map(d=>({...defaultRule(d),size:3,minutes:10,rest:5}));
  const courtOne=plan.courts.find(c=>c.name==="Court 1"),courtTwo=plan.courts.find(c=>c.name==="Court 2");
  if(!courtOne||!courtTwo)return fail(409,"Harbour needs Court 1 and Court 2 on the test day.");
  let team=deserializePrivateRun(String(row.state_json));
  if(team.tournament||team.eventDate!==draft.date||team.format!=="pools-knockout"||team.registration.length!==6||
     team.rules?.slots.map(s=>s.category).join(",")!=="any-singles,any-doubles,any-doubles"||
     team.registration.some(t=>t.captain||t.members.some(p=>!p.manual||!p.name.startsWith("Test "))||
       t.members.filter(p=>!p.reserve).length!==2||t.members.filter(p=>p.reserve).length!==1))
    return fail(409,"The roster no longer matches the prepared fictional Harbour field. Nothing was replaced.");

  const person=(name:string)=>({id:randomUUID(),name});
  const captainNames=team.registration.map((_,i)=>person(i===0?sharedName:"Test Captain "+(i+1)));
  const actor={organiser:true,person:"harbour-fixture-setup"};
  for(const [i,roster] of team.registration.entries()){
    const captain=captainNames[i];
    team=runCommand(team,actor,{action:"add-roster-player",team:roster.name},undefined,undefined,
      {person:captain.id,name:captain.name,birthDate:"1990-01-01",gender:"men"});
    const player=team.registration[i].members.find(p=>p.person===captain.id)!;
    team=runCommand(team,actor,{action:"captain",team:roster.name,player:player.id});
    team=runCommand(team,actor,{action:"check-in",team:roster.name});
  }
  team=runCommand(team,actor,{action:"lock-registration"});
  const tie=team.tournament?.fixtures.find(f=>f.state.sides.a.name===team.registration[0].name||f.state.sides.b.name===team.registration[0].name);
  if(!tie)return fail(409,"There is no suitable Harbour pool tie.");
  for(const side of ["a","b"] as const){
    const roster=team.registration.find(t=>t.name===tie.state.sides[side].name)!;
    const starterIds=new Set(roster.members.filter(p=>!p.reserve).map(p=>p.id));
    const captain=roster.members.find(p=>p.person===roster.captain)!;
    const lineup=suggestLineup({...tie.state,roster:{...tie.state.roster,[side]:[...starterIds]}},side);
    if(!lineup)return fail(409,"The fictional team lineup could not be set.");
    if(captain.person===captainNames[0].id){
      const others=[...starterIds].filter(id=>id!==captain.id);
      lineup.m1=[captain.id];lineup.m2=[captain.id,others[0]];lineup.m3=others;
    }
    team=runCommand(team,{organiser:false,person:captain.person},{action:"submit-lineup",fixture:tie.id,lineup});
  }
  team=runCommand(team,actor,{action:"lock-lineups",fixture:tie.id});
  team=runCommand(team,actor,{action:"schedule",fixture:tie.id,day:0,start:600});

  const common=captainNames[0];
  const singlesPlayers=[common,person("Test Singles Two"),person("Test Singles Three")];
  const doublesPlayers=[common,...Array.from({length:5},(_,i)=>person("Test Doubles "+(i+2)))];
  const people=[...captainNames,...singlesPlayers.slice(1),...doublesPlayers.slice(1)];
  const entry=(p:{id:string;name:string},partner?:{id:string;name:string})=>({
    id:randomUUID(),lead:p.id,partner:partner?.id??null,label:partner?p.name+" / "+partner.name:p.name,
  });
  const fields=[{division:singles,entries:singlesPlayers.map(p=>entry(p)),court:courtOne,start:540},
    {division:doubles,entries:[0,2,4].map(i=>entry(doublesPlayers[i],doublesPlayers[i+1])),court:courtTwo,start:705}];
  const playerMap=new Map<string,string[]>(fields.flatMap(f=>f.entries.map(e=>[e.id,[e.lead,...(e.partner?[e.partner]:[])]] as const)));
  const runs=fields.map(({division,entries,court,start})=>{
    const state:RunState={entrantKind:division.kind as "singles"|"doubles",checkedIn:entries.map(e=>e.id),
      pairs:entries.map(({id,label})=>({id,label})),courtMinutes:{play:10},
      matches:circleDraw(entries.length).map((m,i)=>{
        // Give Court 1 both a singles block and one later doubles booking.
        const assigned=division.kind==="doubles"&&i===0?courtOne:court;
        return {...m,date:draft.date,time:timeText(start+(division.kind==="doubles"?25:15)*i),court:assigned.name,courtId:assigned.id};
      })};
    return {division,entries,state};
  });
  const bookings=[...runs.flatMap(({division,state})=>divisionBookings(division.id,draft.date,state,playerMap,plan)),...teamBookings(team)];
  if(bookings.some(b=>{
    const court=plan.courts.find(c=>c.name===b.court), end=b.start+(b.minutes??0);
    return !court||!plan.windows.some(w=>w.court===court.id&&w.date===b.date&&w.start<=b.start&&w.end>=end)||
      plan.bookings.some(w=>w.court===court.id&&w.date===b.date&&w.start<end&&b.start<w.start+w.minutes);
  })||bookings.some((b,i)=>sharedCourtIssue([b],bookings.slice(i+1))))
    return fail(409,"The fixture times conflict with the saved Harbour court plan. Nothing was booked.");

  const token=randomUUID();
  const seeded={...team,harbourSeed:token};
  const teamRevision=Number(row.team_revision)+1;
  const lease="EXISTS (SELECT 1 FROM wpu_private_team_editions WHERE event_id=? AND revision=? AND action='harbour-court-fixtures' AND json_extract(state_json,'$.harbourSeed')=?)";
  const leaseArgs=[event,teamRevision,token];
  const writes:{sql:string;params:unknown[]}[]=[{sql:`
    INSERT INTO wpu_private_team_editions(event_id,revision,actor_account_id,action,state_json)
    SELECT e.id,?,?,'harbour-court-fixtures',? FROM wpu_studio_events e
    WHERE e.id=? AND e.revision=? AND e.published_revision=e.revision AND ${organiserPredicate("e.organisation_id")}
      AND (SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id)=?
      AND COALESCE((SELECT revision FROM wpu_event_schedule_drafts WHERE event_id=e.id),0)=?
      AND NOT EXISTS (SELECT 1 FROM wpu_event_registration WHERE event_id=e.id)
      AND NOT EXISTS (SELECT 1 FROM wpu_event_registration_setup WHERE event_id=e.id)
      AND NOT EXISTS (SELECT 1 FROM wpu_event_external_rosters WHERE event_id=e.id)
      AND NOT EXISTS (SELECT 1 FROM wpu_tournament_runs WHERE event_id=e.id)`,
    params:[teamRevision,account,serializePrivateRun(seeded),event,row.revision,account,row.team_revision,workspace.revision]}];
  writes.push({sql:`INSERT INTO wpu_persons(id,display_name,birth_date)
    SELECT json_extract(value,'$.id'),json_extract(value,'$.name'),'1990-01-01' FROM json_each(?) WHERE ${lease}`,
    params:[JSON.stringify(people),...leaseArgs]});
  if(!workspace.revision)writes.push({sql:`INSERT INTO wpu_event_schedule_drafts(event_id,revision,plan_json,actor_account_id)
    SELECT ?,1,?,? WHERE ${lease}`,params:[event,JSON.stringify({plans:[plan]}),account,...leaseArgs]});
  for(const {division,entries,state} of runs){
    writes.push({sql:`INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone,paused)
      SELECT e.id,?,?,?,?,unixepoch()-1,0,'SGD','Fictional court test. Registration is closed.','harbour-test@example.invalid',
        json(d.value),json_extract(e.published_json,'$.programme.date'),json_extract(e.published_json,'$.programme.venue'),
        json_extract(e.published_json,'$.programme.timezone'),1
      FROM wpu_studio_events e,json_each(e.published_json,'$.programme.divisions') d
      WHERE e.id=? AND json_extract(d.value,'$.id')=? AND ${lease}`,
      params:[division.id,division.name,division.kind,division.capacity,event,division.id,...leaseArgs]});
    writes.push({sql:`INSERT INTO wpu_event_entries(id,event_id,division_id,lead_id,partner_id,status,reserved,created_at)
      SELECT json_extract(value,'$.id'),?,?,json_extract(value,'$.lead'),json_extract(value,'$.partner'),'confirmed',1,unixepoch()
      FROM json_each(?) WHERE ${lease}`,params:[event,division.id,JSON.stringify(entries),...leaseArgs]});
    writes.push({sql:`INSERT INTO wpu_tournament_runs(event_id,division_id,revision,state_json,actor_account_id,action,detail_json)
      SELECT ?,?,1,?,?,'schedule','{"kind":"harbour-court-fixtures"}' WHERE ${lease}`,
      params:[event,division.id,JSON.stringify(state),account,...leaseArgs]});
  }
  await batchD1(writes);
  const committed=await queryD1(`SELECT 1 WHERE ${lease}`,leaseArgs);
  if(!committed.length)return fail(409,"Harbour changed before the fixtures could be saved. Nothing was replaced.");
  return {ok:true as const,booked:bookings.length,sharedPlayer:sharedName};
}

/** Attach the signed-in, consenting organiser to the one existing fictional
 * participant. Match and roster IDs do not change. This does not edit a Passport. */
export async function takeHarbourTestRole(account:string,event:string,confirmed:unknown){
  if(!isTournamentTestEvent(event))return fail(404,"The Harbour test role is not available for this event.");
  if(confirmed!==true)return fail(422,"Confirm you want to use your WPU account for Harbour only.");
  const [row]=await queryD1(`SELECT e.revision,e.published_revision,s.revision AS team_revision,s.state_json,a.person_id,
    ${liveCourtRevisionGuard("e.id")} AS run_guard,
    (SELECT COUNT(*) FROM wpu_tournament_runs x WHERE x.event_id=e.id AND x.public_revision IS NULL
      AND NOT EXISTS(SELECT 1 FROM json_each(x.state_json,'$.matches')
        WHERE json_extract(value,'$.startedAt') IS NOT NULL OR json_extract(value,'$.outcome') IS NOT NULL)) AS unstarted_runs
    FROM wpu_studio_events e JOIN wpu_accounts a ON a.id=? AND a.status='active'
    JOIN wpu_player_profiles q ON q.person_id=a.person_id
    JOIN wpu_private_team_editions s ON s.event_id=e.id AND s.revision=(
      SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id)
    WHERE e.id=? AND json_extract(e.published_json,'$.programme.title') LIKE '[WPU TEST] Harbour%'
    AND e.published_revision=e.revision
    AND EXISTS(SELECT 1 FROM wpu_auth_emails h WHERE h.account_id=a.id AND h.verified_at IS NOT NULL)
    AND ${organiserPredicate("e.organisation_id")}`,[account,event,account]);
  if(!row)return fail(404,"The Harbour test role needs a verified WPU Passport and the published Harbour test programme.");
  const state=deserializePrivateRun(String(row.state_json)) as ReturnType<typeof deserializePrivateRun>&{harbourSeed?:string;harbourRole?:string};
  if(!state.harbourSeed||state.harbourRole||Number(row.unstarted_runs)!==2||!state.tournament||
    state.tournament.fixtures.some(f=>f.state.started.length||Object.keys(f.state.scores).length))
    return fail(409,"The fictional test role is already taken or the event has changed. Nothing was replaced.");
  const team=state.registration.find(t=>t.members.some(p=>p.name===sharedName&&p.person===t.captain));
  const player=team?.members.find(p=>p.person===team.captain);
  if(!team||!player)return fail(409,"The fictional shared player is not available.");
  const person=String(row.person_id), prior=player.person;
  if(state.registration.some(t=>t.members.some(p=>p.person===person)))
    return fail(409,"Your Passport already has a place in the team roster.");
  const token=randomUUID();
  team.captain=person;
  player.person=person;
  state.harbourRole=token;
  const revision=Number(row.team_revision)+1;
  const lease="EXISTS(SELECT 1 FROM wpu_private_team_editions WHERE event_id=? AND revision=? AND action='harbour-match-day-role' AND json_extract(state_json,'$.harbourRole')=?)";
  const leaseArgs=[event,revision,token];
  await batchD1([{sql:`
    INSERT INTO wpu_private_team_editions(event_id,revision,actor_account_id,action,state_json)
    SELECT e.id,?,?,'harbour-match-day-role',? FROM wpu_studio_events e
    WHERE e.id=? AND e.revision=? AND e.published_revision=e.revision AND ${organiserPredicate("e.organisation_id")}
    AND (SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id)=?
    AND ${liveCourtRevisionGuard("e.id")}=?
    AND (SELECT COUNT(*) FROM wpu_event_entries t WHERE t.event_id=e.id AND t.lead_id=? AND t.status='confirmed')=2
    AND NOT EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=e.id AND (t.lead_id=? OR t.partner_id=?))
    AND EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_player_profiles q ON q.person_id=a.person_id
      JOIN wpu_auth_emails h ON h.account_id=a.id AND h.verified_at IS NOT NULL
      WHERE a.id=? AND a.person_id=? AND a.status='active')
    `,params:[revision,account,serializePrivateRun(state),event,row.revision,account,row.team_revision,row.run_guard,prior,person,person,account,person]},
    {sql:`UPDATE wpu_event_entries SET lead_id=? WHERE event_id=? AND lead_id=? AND status='confirmed' AND ${lease}`,
      params:[person,event,prior,...leaseArgs]}]);
  if(!(await queryD1("SELECT 1 WHERE "+lease,leaseArgs)).length)
    return fail(409,"Harbour or your test role changed. Nothing was replaced.");
  return {ok:true as const};
}
