import { changeTeamLine } from "./team-officiating.ts";
import { teamVenueAvailability } from "./venue-availability.ts";
import { venueMinute } from "../scheduling/court-recommendations.ts";
import type { OfficialAssignment } from "../tournaments/round-robin.ts";
import { matchDay } from "../tournaments/match-day.ts";
import { isManagedPilotEvent, isTeamAcceptanceEvent } from "../events/tournament-test-event.ts";
import { buildTeamResult } from "./publication.ts";
import { playerDetails } from "../entries/external-csv.ts";
import { searchRosterPassports, verifiedRosterPassport } from "../entries/roster-passports.ts";
import { bookingOfficialPeople, liveBookingsForTeams, liveCourtRevisionGuard, sharedCourtsEnabled } from "../scheduling/shared-court-service.ts";
import { officialBookingIssue, changedBookings, moveRecoveryIssue, organiserCourtBoard, sharedCourtIssue, startRecoveryIssue, teamBookings } from "../scheduling/shared-courts.ts";
import { createHash, randomBytes } from "node:crypto";
import { isCalendarDate } from "../events/competition.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { queryD1 } from "../supporters-db.ts";
import { defaultTeamFormat, isTeamFormat } from "./tournament.ts";
import { parseTeamRules } from "./fixture.ts";
import { createPrivateRun, deserializePrivateRun, privateView, readTeamField, RunError, runCommand, serializePrivateRun, type Actor, type Command, type PrivateRun, type RosterPlayer } from "./private-run.ts";

export function privateTeamPilotEnabled(event?:string){
  if(isTeamAcceptanceEvent(event))return true;
  const context=(globalThis as unknown as Record<symbol,{env?:{WPU_PRIVATE_TEAM_PILOT_ENABLED?:string}}|undefined>)[Symbol.for("__cloudflare-context__")];
  return (context?.env?.WPU_PRIVATE_TEAM_PILOT_ENABLED??process.env.WPU_PRIVATE_TEAM_PILOT_ENABLED)==="true";
}
const verifiedAccount=`a.status='active' AND EXISTS(
  SELECT 1 FROM wpu_auth_emails h WHERE h.account_id=a.id AND h.verified_at IS NOT NULL)`;
const digest=(code:string)=>createHash("sha256").update(code).digest("hex");
type Context={actor:Actor;draftTeamCount:number;slug:string;teamDivision?:{id:string;name:string};publicationRevision:number|null;resultRevision:number;eventDate?:string;published:boolean;timezone:string;eventRevision:number;revision:number;state?:PrivateRun};
async function load(account:string,event:string):Promise<Context>{
  const [r]=await queryD1(`SELECT s.revision,s.state_json,(SELECT COUNT(*) FROM json_each(e.draft_json,'$.divisions') d
      WHERE json_extract(d.value,'$.kind')='team') AS draft_team_count,e.published_revision,e.slug,e.revision AS event_revision,
    (SELECT MAX(revision) FROM wpu_private_team_editions p WHERE p.event_id=e.id AND p.action='publish-results') AS team_publication,
    (SELECT MAX(revision) FROM wpu_private_team_editions p WHERE p.event_id=e.id AND p.action<>'stream') AS team_result_revision,
    (SELECT CASE WHEN COUNT(*)=1 THEN json_object('id',json_extract(value,'$.id'),'name',json_extract(value,'$.name')) END
      FROM json_each(e.published_json,'$.programme.divisions') WHERE json_extract(value,'$.kind')='team') AS team_division,json_extract(e.draft_json,'$.date') AS event_date,
    COALESCE(json_extract(e.published_json,'$.programme.timezone'),json_extract(e.draft_json,'$.timezone')) AS timezone,
    p.id,p.display_name,p.birth_date,p.gender,q.person_id AS passport,(${organiserPredicate("e.organisation_id")}) AS organiser
    FROM wpu_studio_events e JOIN wpu_accounts a ON a.id=? AND ${verifiedAccount}
    JOIN wpu_persons p ON p.id=a.person_id LEFT JOIN wpu_player_profiles q ON q.person_id=p.id
    LEFT JOIN wpu_private_team_editions s ON s.event_id=e.id AND s.revision=(
      SELECT MAX(previous.revision) FROM wpu_private_team_editions previous WHERE previous.event_id=e.id)
    WHERE e.id=?`,[account,account,event]);
  if(!r)throw new RunError(404,"Private tournament not found.");
  const actor:Actor={person:String(r.id),organiser:r.organiser===1};
  if(r.passport&&typeof r.birth_date==="string"&&isCalendarDate(r.birth_date)&&(r.gender==="male"||r.gender==="female")){
    actor.passport={name:String(r.display_name),birthDate:r.birth_date,gender:r.gender==="male"?"men":"women"};
  }
  return {actor,draftTeamCount:Number(r.draft_team_count),slug:String(r.slug),teamDivision:r.team_division?JSON.parse(String(r.team_division)):undefined,
    publicationRevision:r.team_publication===null?null:Number(r.team_publication),resultRevision:Number(r.team_result_revision??0),eventDate:typeof r.event_date==="string"&&isCalendarDate(r.event_date)?r.event_date:undefined,published:r.published_revision!==null,
    timezone:String(r.timezone??"UTC"),eventRevision:Number(r.event_revision),revision:Number(r.revision??0),state:r.state_json?deserializePrivateRun(String(r.state_json)):undefined};
}
async function runView(account:string,event:string,state:PrivateRun,ctx:Context,revision=ctx.revision){
  const actor=ctx.actor;
  const division=isTeamAcceptanceEvent(event)?ctx.teamDivision:undefined;
  const base=privateView(state,actor);
  const schedule=division&&base.viewer?await matchDay({account,role:"captain",event}).catch(()=>null):undefined;
  const view={...base,...(schedule?{matchDay:{rows:schedule.rows,timezone:schedule.timezone}}:{}),...(division&&actor.organiser?{publication:{
    revision:ctx.publicationRevision, division:division.id, slug:ctx.slug,
    current:ctx.publicationRevision===ctx.resultRevision,
    ready:!!buildTeamResult(state,{revision,replaces:ctx.publicationRevision,division:division.id,name:division.name,timezone:ctx.timezone}),
  }}:{})};
  if(!actor.organiser||!sharedCourtsEnabled(event))return view;
  const {bookings,workspace}=await liveBookingsForTeams(account,event);
  const plan=workspace?.revision?workspace.book.plans[0]:undefined;
  const scheduleDays=plan?teamVenueAvailability(state,plan,bookings,ctx.timezone).days.map(({day,opening})=>({
    date:new Date(Date.parse(state.eventDate+"T00:00:00Z")+day*86400000).toISOString().slice(0,10),day,opening,
  })):undefined;
  return {...view,courtBoard:organiserCourtBoard([...teamBookings(state),...bookings],state.streams),
    ...(scheduleDays?{scheduleDays}:{})};
}
export async function readPrivateTeamRun(account:string,event:string) {
  const ctx=await load(account,event);
  if(!ctx.state)throw new RunError(404,"Private tournament not found.");
  return {revision:ctx.revision,run:await runView(account,event,ctx.state,ctx)};
}
export async function searchPrivateTeamPlayers(account:string,event:string,term:string){
  const ctx=await load(account,event);
  if(!ctx.actor.organiser||!ctx.state)throw new RunError(404,"Private tournament not found.");
  if(ctx.state.tournament||ctx.published&&!isTeamAcceptanceEvent(event))throw new RunError(409,"The team roster is locked.");
  const result=await searchRosterPassports(term);
  if(!result.ok)throw new RunError(result.status,result.error);
  return {players:result.players};
}
async function rosterPlayer(event:string,command:Command):Promise<RosterPlayer>{
  if(command.passportCode!==undefined){
    const found=await verifiedRosterPassport(command.passportCode);
    if(!found)throw new RunError(422,"Select an active, verified WPU Passport.");
    const p=found.profile;
    if(typeof p.birth_date!=="string"||!isCalendarDate(p.birth_date)||(p.gender!=="male"&&p.gender!=="female"))
      throw new RunError(422,"This player needs to complete date of birth and gender in their WPU Passport before joining a team.");
    return {person:String(p.person_id),name:String(p.display_name),birthDate:p.birth_date,gender:p.gender==="male"?"men":"women"};
  }
  const p=playerDetails(command.player);
  if(!p?.birthDate||!p.gender)throw new RunError(422,"Enter first and last names, date of birth and gender for team eligibility.");
  const name=p.firstName+" "+p.lastName;
  return {person:"guest:"+digest(JSON.stringify([event,name.normalize("NFKC").toLowerCase().replace(/\s+/gu," "),p.birthDate])),
    name,birthDate:p.birthDate,gender:p.gender==="male"?"men":"women",manual:true};
}
const teamRefereeDeskActions=new Set(["team-official-assign","team-official-return","team-official-clear-flag","rally-release"]);
const teamRefereeActions=new Set(["start-match","rally-claim","rally-edit","rally-submit","official-flag","official-finish","official-report"]);
const captainAction=(action:string)=>action==="submit-lineup"||action==="request-substitution";
export async function changePrivateTeamRun(account:string,event:string,cmd:Command,referee?:{account:string;person:string}){
  const ctx=await load(account,event);
  const action=cmd.action;
  if(typeof action!=="string")throw new RunError(400,"Choose a tournament command.");
  if(action!=="create"&&!ctx.state)throw new RunError(404,"Private tournament not found.");
  if(action!=="create"&&action!=="join"&&ctx.state)privateView(ctx.state,ctx.actor);
  if(action!=="create"&&action!=="join"&&!captainAction(action)&&!ctx.actor.organiser)
    throw new RunError(403,"Only the event organiser can do that.");
  if(action!=="join"&&cmd.revision!==ctx.revision)throw new RunError(409,"This tournament has changed. Reload before applying the command.");
  const clock=sharedCourtsEnabled(event)?new Date().toISOString():undefined;
  if(referee&&!teamRefereeActions.has(action)||!referee&&teamRefereeActions.has(action))
    throw new RunError(403,"This action isn’t available to this role.");
  if((action==="shift-court"||action==="move-match"||action==="schedule"&&(cmd.day!==undefined||cmd.start!==undefined))&&!sharedCourtsEnabled(event))throw new RunError(400,"Unknown tournament command.");
  let next:PrivateRun, invite:string|undefined;
  // Read once before allocation and retain this exact snapshot for the CAS guard.
  const allocationShared=clock&&ctx.state&&["schedule","move-match","shift-court"].includes(action)
    ?await liveBookingsForTeams(account,event):null;
  const allocationPlan=allocationShared?.workspace?.revision?allocationShared.workspace.book.plans[0]:undefined;
  const availability=allocationPlan&&ctx.state?teamVenueAvailability(ctx.state,allocationPlan,allocationShared!.bookings,ctx.timezone,await bookingOfficialPeople([],[ctx.state])):undefined;
  if(referee||teamRefereeDeskActions.has(action)){
    if(!isManagedPilotEvent(event)||!ctx.published||!ctx.teamDivision||!ctx.actor.organiser||!clock)
      throw new RunError(404,"Team referee scoring isn’t available here.");
    const fixture=ctx.state?.tournament?.fixtures.find(f=>f.id===cmd.fixture);
    const slot=fixture?.state.rules.slots.find(m=>m.id===cmd.match);
    if(!fixture||!slot||!fixture.state.locked||!fixture.state.courts[slot.id])
      throw new RunError(404,"Choose a scheduled team match with locked lineups.");
    const state=fixture.state;
    const line=state.officiating?.[slot.id];
    const playing=new Set([...(state.submitted.a?.[slot.id]??[]),...(state.submitted.b?.[slot.id]??[])]);
    const isPlaying=(person:string)=>ctx.state!.registration.some(team=>team.members.some(p=>p.person===person&&playing.has(p.id)));
    if(referee&&(line?.assigned?.account!==referee.account||line.assigned.assignedBy!==account||isPlaying(referee.person)))
      throw new RunError(404,"This match is not assigned to you.");
    if(action==="start-match"){
      const booking=teamBookings(ctx.state!).find(b=>b.id===fixture.id+"/"+slot.id)!;
      const now=venueMinute(clock,ctx.timezone);
      if(!now||now.date<booking.date||now.date===booking.date&&now.minute<booking.start)
        throw new RunError(409,"This match is not due yet. Ask the desk to approve an earlier start.");
      if(state.started.includes(slot.id))return {revision:ctx.revision};
      next=runCommand(ctx.state!,ctx.actor,{...cmd,action:"start"},undefined,clock);
    }else{
      let assigned:OfficialAssignment|undefined;
      if(action==="team-official-assign"){
        if(typeof cmd.playerCode!=="string")throw new RunError(422,"Enter a WPU Passport ID, or remove the assignment.");
        const code=cmd.playerCode.trim().toUpperCase();
        if(code){
          const passport=await verifiedRosterPassport(code);
          if(!passport)throw new RunError(422,"No active verified Passport matches this ID.");
          const [a]=await queryD1(`SELECT a.id FROM wpu_accounts a WHERE a.person_id=? AND ${verifiedAccount} ORDER BY a.id LIMIT 1`,[passport.profile.person_id]);
          if(!a)throw new RunError(422,"No active verified account matches this Passport.");
          if(isPlaying(String(passport.profile.person_id)))throw new RunError(422,"Assign a referee who is not playing this match.");
          assigned={account:String(a.id),assignedBy:account,name:String(passport.profile.display_name)};
        }
      }
      const result=changeTeamLine(state,slot,cmd,clock,assigned);
      if(!result.ok)throw new RunError(result.status,result.error);
      if(!result.changed)return {revision:ctx.revision};
      next=structuredClone(ctx.state!);
      const updated=next.tournament!.fixtures.find(f=>f.id===fixture.id)!.state;
      (updated.officiating??={})[slot.id]=result.line;
      if(result.finished)(updated.finishedAt??={})[slot.id]??=clock;
    }
  }else if(action==="create"){
    if(!ctx.actor.organiser)throw new RunError(404,"Private tournament not found.");
    if(isManagedPilotEvent(event)&&!ctx.published&&ctx.draftTeamCount!==1)throw new RunError(409,"Add exactly one team division before creating a team setup.");
    if(ctx.state||ctx.published&&!(isManagedPilotEvent(event)&&ctx.teamDivision)||!ctx.eventDate)throw new RunError(409,"Choose a dated event with no team setup yet. Published test events need one team division.");
    const rules=cmd.rules===undefined?undefined:parseTeamRules(cmd.rules);
    if(cmd.rules!==undefined&&!rules)throw new RunError(422,"Review the match lines, roster size, appearance limit, rest and courts.");
    if(cmd.format!==undefined&&!isTeamFormat(cmd.format))throw new RunError(422,"Choose a competition format.");
    const format=isTeamFormat(cmd.format)?cmd.format:defaultTeamFormat;
    const names=cmd.teamNames===undefined?undefined:readTeamField(cmd.teamNames,format);
    next=createPrivateRun(ctx.eventDate,rules,format,names,cmd.poolCount,cmd.poolScoring,cmd.thirdPlace);
  }else if(action==="publish-results"){
    if(!isTeamAcceptanceEvent(event)||!ctx.published||!ctx.teamDivision)
      throw new RunError(409,"Publish the programme with exactly one team division in the acceptance event first.");
    if(cmd.confirmed!==true)throw new RunError(422,"Confirm that you reviewed the verified team results.");
    if(ctx.resultRevision===ctx.publicationRevision)return {revision:ctx.revision,run:await runView(account,event,ctx.state!,ctx)};
    const result=buildTeamResult(ctx.state!,{revision:ctx.revision+1,replaces:ctx.publicationRevision,
      division:ctx.teamDivision.id,name:ctx.teamDivision.name,timezone:ctx.timezone});
    if(!result)throw new RunError(409,"Verify every team tie and resolve any correction before publishing.");
    next={...ctx.state!,publicTeamResult:result};
  }else{
    let secret:string|undefined;
    if(action==="invite"){invite=randomBytes(24).toString("hex");secret=digest(invite);}
    if(action==="join"){
      if(typeof cmd.invite!=="string"||!(/^[0-9a-f]{48}$/).test(cmd.invite))throw new RunError(404,"Team invitation not found.");
      secret=digest(cmd.invite);
    }
    const player=action==="add-roster-player"?await rosterPlayer(event,cmd):undefined;
    next=runCommand(ctx.state!,ctx.actor,cmd,secret,clock,player,availability);
  }
  if(action!=="publish-results")delete next.publicTeamResult;
  const officials=clock?await bookingOfficialPeople([],ctx.state?[ctx.state,next]:[next]):new Map<string,string>();
  const before=clock&&ctx.state?teamBookings(ctx.state,officials):[];
  const after=clock?teamBookings(next,officials):[];
  const changed=changedBookings(before,after).filter(b=>action!=="team-official-assign"||!!b.official);
  const shared=changed.length?(allocationShared??await liveBookingsForTeams(account,event)):null;
  if(shared){
    const all=[...after,...shared.bookings];
    const issue=(action==="start"||action==="start-match")&&clock?
      changed.map(slot=>startRecoveryIssue(slot,all,clock)).find(Boolean)??officialBookingIssue(changed,all)??sharedCourtIssue(changed,shared.bookings):
      officialBookingIssue(changed,all)??sharedCourtIssue(changed,shared.bookings)??moveRecoveryIssue(changed,all,ctx.timezone);
    if(issue)throw new RunError(422,issue);
    const plan=shared.workspace?.revision?shared.workspace.book.plans[0]:undefined;
    if(plan)for(const slot of changed){
      const court=plan.courts.find(c=>c.name.trim().toLowerCase()===slot.court.toLowerCase());
      const end=slot.start+slot.minutes!;
      if(!court||!plan.windows.some(w=>w.court===court.id&&w.date===slot.date&&w.start<=slot.start&&end<=w.end)||
        plan.bookings.some(b=>b.court===court.id&&b.date===slot.date&&slot.start<b.start+b.minutes&&b.start<end))
        throw new RunError(422,"This team match is outside the saved court hours or overlaps a venue reservation.");
    }
  }
  if(action==="shift-court"&&shared){
    const changes=changed.map(({id,court,date,start})=>({
      id,court,date,before:before.find(b=>b.id===id)!.start,after:start,
    }));
    const receipt=digest(JSON.stringify([account,event,ctx.eventRevision,ctx.revision,shared.guard,shared.workspace?.revision,changes]));
    if(cmd.preview===true)return {revision:ctx.revision,preview:{changes,receipt}};
    if(cmd.confirmed!==true||cmd.receipt!==receipt)
      throw new RunError(409,"The court plan or tournament changed, or the delay was not confirmed. Review a fresh preview.");
  }
  const guard=shared?`AND ${liveCourtRevisionGuard("e.id")}=?`:"";
  const planGuard=shared?.workspace?`AND e.revision=? AND
    COALESCE((SELECT revision FROM wpu_event_schedule_drafts WHERE event_id=e.id),0)=?`:"";
  const organiserOnly=action!=="join"&&!captainAction(action);
  const written=await queryD1(`INSERT INTO wpu_private_team_editions(event_id,revision,actor_account_id,action,state_json)
    SELECT e.id,?,a.id,?,? FROM wpu_studio_events e JOIN wpu_accounts a ON a.id=? AND ${verifiedAccount}
    WHERE e.id=? AND (?=0 OR ${organiserPredicate("e.organisation_id")})
      AND (?<>'create' OR e.published_revision IS NULL OR (?=1 AND e.published_revision IS NOT NULL AND e.revision=?))
      AND (?=0 OR e.revision=?)
      AND COALESCE((SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id),0)=?
    ${guard} ${planGuard}
    ON CONFLICT(event_id,revision) DO NOTHING RETURNING revision`,[
    ctx.revision+1,action,serializePrivateRun(next),referee?.account??account,event,Number(organiserOnly),account,action,Number(isManagedPilotEvent(event)&&ctx.published&&!!ctx.teamDivision),ctx.eventRevision,Number(action==="publish-results"||referee!==undefined||teamRefereeDeskActions.has(action)),ctx.eventRevision,ctx.revision,
    ...(shared?[shared.guard]:[]),...(shared?.workspace?[shared.workspace.eventRevision,shared.workspace.revision]:[]),
  ]);
  if(!written.length)throw new RunError(409,"This tournament or your access changed. Reload before continuing.");
  if(referee)return {revision:ctx.revision+1};
  return {revision:ctx.revision+1,run:await runView(account,event,next,{...ctx,publicationRevision:action==="publish-results"?ctx.revision+1:ctx.publicationRevision,resultRevision:action==="stream"?ctx.resultRevision:ctx.revision+1},ctx.revision+1),...(invite?{invite}:{})};
}

