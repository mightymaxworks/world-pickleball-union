import { matchReference, poolEntryLabels } from "./match-reference.ts";
import { rallyPilotEnabled } from "./rally-pilot.ts";
import { replayRallies } from "./rally-score.ts";
import { isEventSlug } from "../events/model.ts";
import { isTeamAcceptanceEvent,pilotEventSQL,tournamentTestEventId,isManagedPilotEvent } from "../events/tournament-test-event.ts";
import { effectivePublication, stagedScheduleSQL } from "../scheduling/publication-policy.ts";
import { parseScheduleBook, timeText } from "../scheduling/planner.ts";
import { divisionBookings, teamBookings, type CourtBooking } from "../scheduling/shared-courts.ts";
import { deserializePrivateRun } from "../team-events/private-run.ts";
import { teamRallyConfig } from "../team-events/team-officiating.ts";
import { slotName } from "../team-events/fixture.ts";
import { queryD1 } from "../supporters-db.ts";
import { matchBestOf, type RunState } from "./round-robin.ts";

export type MatchDayRow = {
  key:string; date:string; time:string; court:string; division:string; detail?:string; matchCode?:string;
  status:CourtBooking["status"]; publicLabel?:string; publicTeams?:[string,string]; liveScore?:string; liveGames?:[number,number][]; servingSide?:"a"|"b"; personalMatchCode?:string; previous?:{date:string;time:string;court:string};
};
const safeSlot=(key:string,division:string,b:CourtBooking):MatchDayRow=>({
  key,date:b.date,time:timeText(b.start),court:b.court,division,status:b.status,
});
const byStart=(a:MatchDayRow,b:MatchDayRow)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.court.localeCompare(b.court)||a.key.localeCompare(b.key);

// This first match-day rollout is allowlisted. Read only committed, published event
// bookings and keep identity keys, tentative lineups, logs and drafts on the server.
export async function matchDay(input:{slug:string;host?:boolean;hasTeam?:boolean}|{account:string;role:"player"|"captain";event?:string;requirePublishedFixtures?:boolean}){
  const spectator="slug" in input,host=spectator&&input.host===true;
  const event=!spectator&&input.event!==undefined?isTeamAcceptanceEvent(input.event)?input.event:undefined:tournamentTestEventId();
  const withTeams=!host||input.hasTeam===true;
  const managedPersonal=!spectator&&!!event&&isManagedPilotEvent(event);
  if(!event&&!host||spectator&&!isEventSlug(input.slug))return null;
  const [row]=await queryD1(`SELECT e.id,e.slug,e.published_json,p.plan_json,${stagedScheduleSQL("e.draft_json")} AS staged_schedule,${spectator?"NULL":"a.person_id"} AS viewer,
    ${!withTeams?"NULL AS team,NULL AS shifted,NULL AS before_shift":"t.state_json AS team, change.state_json AS shifted, previous.state_json AS before_shift"},
    ${spectator?`(SELECT json_group_array(json_object('division',x.division_id,'state',x.state_json))
      FROM wpu_tournament_runs x WHERE x.event_id=e.id)`:"'[]'"} AS runs
    FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
    ${spectator?"":`JOIN wpu_accounts a ON a.id=? AND a.status='active' AND EXISTS
      (SELECT 1 FROM wpu_auth_emails h WHERE h.account_id=a.id AND h.verified_at IS NOT NULL)`}
    LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id
    ${!withTeams?"":`LEFT JOIN wpu_private_team_editions t ON t.event_id=e.id ${host?`AND ${pilotEventSQL("e.id")}`:""} AND t.revision=(
      SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id)
    LEFT JOIN wpu_private_team_editions change ON change.event_id=e.id AND change.revision=(
      SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id AND action ${managedPersonal?"IN ('shift-court','move-match')":"='shift-court'"})
    LEFT JOIN wpu_private_team_editions previous ON previous.event_id=e.id AND previous.revision=change.revision-1`}
    WHERE e.published_json IS NOT NULL AND ${host?`(${pilotEventSQL("e.id")} OR EXISTS(SELECT 1 FROM wpu_tournament_hosts h WHERE h.organisation_id=e.organisation_id AND h.state='approved'))`:"e.id=?"}
    ${spectator?"AND e.slug=?":""}`,
    spectator?(host?[input.slug]:[event,input.slug]):[input.account,event]);
  if(!row)return null;
  const {programme}=JSON.parse(String(row.published_json)) as {programme:{title:string;date:string;timezone:string;showPublicTeamNames?:unknown;divisions:{id:string;name:string;kind:string}[]}};
  const rows:MatchDayRow[]=[];
  const book=row.plan_json?parseScheduleBook(JSON.parse(String(row.plan_json))):null;
  const plan=book?.plans[0];
  // New private-update consumers require explicit fixture publication even
  // for managed pilots predating the staged marker. Legacy match-day
  // consumers retain their historical policy; captain operations stay scoped.
  const strictPlayer=!spectator&&input.role==="player"&&input.requirePublishedFixtures===true;
  const staged=row.staged_schedule===1;
  const publication=spectator||(!spectator&&input.role==="player"&&(staged||strictPlayer))
    ?effectivePublication(book?.publication,staged||strictPlayer):undefined;
  const programmeWindows=publication?.stage==="programme"?publication.windows.flatMap(w=>{
    const division=programme.divisions.find(d=>d.id===w.division);
    return division?[{...w,name:division.name}]:[];
  }):[];
  if(publication&&publication.stage!=="fixtures")
    return {slug:String(row.slug),title:programme.title,timezone:programme.timezone,rows,programmeWindows};
  if(spectator)for(const {division,state} of JSON.parse(String(row.runs)) as {division:string;state:string}[]){
    const d=programme.divisions.find(d=>d.id===division&&d.kind!=="team");
    if(!d)continue;
    const run=JSON.parse(state) as RunState;
    const labels=poolEntryLabels(run.pools?.groups);
    const fixtures=new Map(run.matches.map(m=>[m.id,m]));
    for(const b of divisionBookings(division,programme.date,run,new Map(),plan)){
      const entry=safeSlot(division+":"+b.id,d.name,b);
      const fixture=fixtures.get(b.id);
      entry.matchCode=matchReference(String(row.slug),division,b.id);
      if(fixture?.pool!==undefined)entry.detail=labels.get(fixture.a)+" vs "+labels.get(fixture.b);
      if(fixture?.bracketPhase)entry.detail=fixture.bracketPhase==="Final reset"&&fixture.a<0?
        "Final reset · If needed":fixture.bracketPhase;
      if(fixture?.placement)entry.detail="Third-place playoff";
      if(b.status==="playing"&&rallyPilotEnabled(String(row.id))){
        const bestOf=fixture?matchBestOf(run,fixture):1;
        
        const board=fixture?.rally&&replayRallies({doubles:run.entrantKind!=="singles",bestOf,rules:fixture.gameRules},fixture.rally.events.map(e=>e.value));
        if(board&&(board.current||board.complete)){
          entry.liveScore=board.score.join("–");
          entry.liveGames=board.games.map(([a,b])=>[a,b]);
          if(board.server)entry.servingSide=board.server.side;
        }
      }
      rows.push(entry);
    }
  }
  const teamDivision=programme.divisions.filter(d=>d.kind==="team");
  if(row.team&&teamDivision.length===1){
    const team=deserializePrivateRun(String(row.team));
    const person=typeof row.viewer==="string"?row.viewer:undefined;
    const own=person?team.registration.find(t=>t.members.some(p=>p.person===person)):undefined;
    const fixtures=new Map(team.tournament?.fixtures.flatMap(f=>f.state.rules.slots.map(slot=>[f.id+"/"+slot.id,{f,slot}] as const)));
    const previous=new Map(row.before_shift?teamBookings(deserializePrivateRun(String(row.before_shift))).map(b=>[b.id,b]):[]);
    const shifted=new Map(row.shifted?teamBookings(deserializePrivateRun(String(row.shifted))).map(b=>[b.id,b]):[]);
    for(const b of teamBookings(team)){
      const source=fixtures.get(b.id);
      if(!source?.f.state.locked)continue;
      const {f,slot}=source;
      if(!spectator&&(!own||b.status==="complete"||(input.role==="player"?!b.players.includes(person!):
        own.name!==f.state.sides.a.name&&own.name!==f.state.sides.b.name)))continue;
      const output=safeSlot("team:"+b.id,teamDivision[0].name,b);
      if(spectator){
        output.matchCode=matchReference(String(row.slug),teamDivision[0].id,b.id);
        const pool=f.pool;
        const group=pool?team.tournament?.groups[pool]:undefined;
        if(group&&pool)output.detail=[f.state.sides.a,f.state.sides.b].map(side=>pool+(group.findIndex(entry=>entry.name===side.name)+1)).join(" vs ");
      }
      if(spectator&&programme.showPublicTeamNames===true){output.publicTeams=[f.state.sides.a.name,f.state.sides.b.name];output.publicLabel=output.publicTeams.join(" vs ");}
      const rally=f.state.officiating?.[slot.id]?.rally;
      if(spectator&&b.status==="playing"&&rally&&rallyPilotEnabled(String(row.id))){
        const board=replayRallies(teamRallyConfig(slot),rally.events.map(e=>e.value));
        if(board&&(board.current||board.complete)){
          output.liveScore=board.score.join("–");
          output.liveGames=board.games.map(([a,b])=>[a,b]);
          if(board.server)output.servingSide=board.server.side;
        }
      }
      if(!spectator){
        // A personal reference stays server-side until checked against the public schedule.
        output.personalMatchCode=matchReference(String(row.slug),teamDivision[0].id,b.id);
        output.detail=slotName(slot)+" · vs "+(own?.name===f.state.sides.a.name?f.state.sides.b.name:f.state.sides.a.name);
        const old=previous.get(b.id), saved=shifted.get(b.id);
        if(old&&saved&&saved.start===b.start&&saved.court===b.court&&saved.date===b.date&&
          (old.start!==b.start||old.date!==b.date||old.court!==b.court))
          output.previous={time:timeText(old.start),date:old.date,court:old.court};
      }
      rows.push(output);
    }
  }
  return {slug:String(row.slug),title:programme.title,timezone:programme.timezone,rows:rows.sort(byStart),programmeWindows};
}
