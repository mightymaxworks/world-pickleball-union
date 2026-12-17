import { matchReference } from "./match-reference.ts";
import { changeTeamOfficialFixture, teamOfficialFixtures, teamOfficialKey } from "../team-events/team-official-service.ts";
import { isManagedPilotEvent } from "../events/tournament-test-event.ts";
import { approvedHostEvent } from "../events/host-onboarding.ts";
import { rallyPilotEnabled } from "./rally-pilot.ts";
import { readRallyEvent,replayRallies } from "./rally-score.ts";
import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { readLaunchReadiness } from "../events/launch-service.ts";
import { isEventId } from "../events/model.ts";
import { externalSinglesInUse } from "../entries/external-roster.ts";
import { singlesRunEnabled } from "./entrant.ts";
import { changeRun } from "./service.ts";
import { matchBestOf, parseOutcome, type RunState } from "./round-robin.ts";

const commands=["start-match","official-finish","official-report","official-flag","rally-claim","rally-edit","rally-submit"] as const;
type CourtCommand=typeof commands[number];
const matchKey=/^[a-zA-Z0-9_-]{1,80}$/;
const requestKey=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

async function assignments(account:string, target?:{event:string;division:string;match:string}){
  const rows=await queryD1(`SELECT e.id AS event,e.slug,x.division_id,x.revision,x.state_json,
    json_extract(m.value,'$.id') AS match_id,r.event_date,r.time_zone,r.division_name,
    json_extract(e.published_json,'$.programme.title') AS title
    FROM wpu_tournament_runs x JOIN wpu_studio_events e ON e.id=x.event_id
    JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
    JOIN json_each(x.state_json,'$.matches') m
    WHERE e.published_json IS NOT NULL AND json_extract(m.value,'$.official.account')=?
      AND ${organiserPredicate("e.organisation_id","json_extract(m.value,'$.official.assignedBy')")}
      ${target?"AND e.id=? AND x.division_id=? AND json_extract(m.value,'$.id')=?":""}
    ORDER BY json_extract(m.value,'$.outcome') IS NOT NULL,
       coalesce(json_extract(m.value,'$.date'),r.event_date),json_extract(m.value,'$.time'),e.id,x.division_id,match_id
    LIMIT 60`,[account,...(target?[target.event,target.division,target.match]:[])]);
  return rows.flatMap(row=>{
    const state=JSON.parse(String(row.state_json)) as RunState;
    if(state.standaloneKnockout&&!isManagedPilotEvent(String(row.event)))return [];
    const match=state.matches.find(m=>m.id===row.match_id);
    if(!match?.court||!match.time||!match.official||!state.pairs[match.a]||!state.pairs[match.b])return [];
    return [{event:String(row.event),division:String(row.division_id),revision:Number(row.revision),
      title:String(row.title),slug:String(row.slug),day:match.date??String(row.event_date),timezone:String(row.time_zone),divisionName:String(row.division_name),
      state,match}];
  });
}
type Assignment=Awaited<ReturnType<typeof assignments>>[number];
const gameFormat=({state,match}:Assignment)=>matchBestOf(state,match);
function serialise(row:Assignment){
  const {match,state,event,division,revision,title,day,timezone,divisionName}=row;
  const status:"verified"|"reported"|"court-free"|"playing"|"upcoming"=match.outcome?"verified":match.officialReport?"reported":match.finishedAt?"court-free":match.startedAt?"playing":"upcoming";
  const board=match.rally&&rallyPilotEnabled(event)?replayRallies({doubles:state.entrantKind!=="singles",bestOf:gameFormat(row),rules:match.gameRules},match.rally.events.map(x=>x.value)):null;
  return {event,division,revision,title,day,timezone,divisionName,id:match.id,matchCode:matchReference(row.slug,division,match.id),
    gameRules:match.gameRules,pointScoring:rallyPilotEnabled(event),doubles:state.entrantKind!=="singles",
    rally:board&&match.rally?{board,revision:match.rally.revision,held:!!match.rally.device,canUndo:board.canUndo}:undefined,
    names:[state.pairs[match.a].label,state.pairs[match.b].label] as [string,string],court:match.court!,time:match.time!,
    startedAt:match.startedAt,finishedAt:match.finishedAt,status,format:gameFormat(row),outcome:match.outcome,report:match.officialReport?.outcome,
    note:match.officialNote,flag:match.officialFlag?.kind};
}
export type OfficialFixture=ReturnType<typeof serialise>;
export async function officialFixtures(account:string){
  const [standard,teams]=await Promise.all([assignments(account),teamOfficialFixtures(account)]);
  return [...standard.map(serialise),...teams].sort((a,b)=>Number(a.status==="verified")-Number(b.status==="verified")||
    a.day.localeCompare(b.day)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id)).slice(0,60);
}

const fail=(status:number,error:string)=>({ok:false as const,status,error});
export async function changeOfficialFixture(account:string,body:Record<string,unknown>){
  const {event,division,match,action,revision,receipt}=body;
  if(!isEventId(event)||!isEventId(division)||typeof match!=="string"||!matchKey.test(match)||!commands.includes(action as CourtCommand))
    return fail(400,"Choose one of your assigned matches and a court action.");
  if(teamOfficialKey(match))return changeTeamOfficialFixture(account,{event,division,match},body);
  const [row]=await assignments(account,{event,division,match});
  if(!row)return fail(404,"This match is not assigned to you.");
  const assignedBy=row.match.official!.assignedBy;
  const kind=row.state.entrantKind??"doubles";
  if(kind==="singles"&&!singlesRunEnabled(event)&&!await approvedHostEvent(event)&&!await externalSinglesInUse(event))return fail(404,"This division is no longer available.");
  const outcome=action==="official-report"?parseOutcome(body.outcome,gameFormat(row),row.match.gameRules):undefined;
  if(action==="official-report"){
    if(typeof receipt!=="string"||!requestKey.test(receipt)||!outcome||outcome.kind==="walkover")
      return fail(422,"Enter the completed game scores. Ask the desk to record a walkover.");
    const pending=row.match.officialReport;
    if(pending?.id===receipt) {
      if(JSON.stringify(pending.outcome)!==JSON.stringify(outcome))return fail(409,"This submission was already used for different scores.");
      return {ok:true as const,match:serialise(row)};
    }
    if(row.match.acceptedOfficialReceipt===receipt)return {ok:true as const,match:serialise(row)};
    if(row.match.returnedOfficialReceipt===receipt)return fail(409,"The desk returned this report. Discard the local copy and check its note before submitting again.");
  }
  const rallyAction=typeof action==="string"&&action.startsWith("rally-");
  if(rallyAction&&!rallyPilotEnabled(event))return fail(404,"Point scoring is not available.");
  if(action==="rally-edit"&&typeof receipt==="string"){
    const prior=row.match.rally?.events.find(e=>e.id===receipt);
    if(prior){
      if(row.match.rally?.device!==body.device||JSON.stringify(prior.value)!==JSON.stringify(readRallyEvent(body.rally)))
        return fail(409,"That rally was already recorded. Refresh the scoreboard.");
      return {ok:true as const,match:serialise(row)};
    }
  }
  if(action==="rally-submit"&&typeof receipt==="string"&&
    (row.match.officialReport?.id===receipt||row.match.acceptedOfficialReceipt===receipt))
    return {ok:true as const,match:serialise(row)};
  if(!rallyAction&&revision!==row.revision)return fail(409,"The match changed. Refresh before retrying.");
  if(action==="start-match"){
    const launch=await readLaunchReadiness(assignedBy,event);
    if(launch&&!launch.active&&(!launch.confirmed||launch.blockers.length))
      return fail(409,"The desk needs to confirm Go Live before this match can start.");
    if(row.match.finishedAt)return fail(409,"This match has already finished on court.");
  }
  const updated=await changeRun(assignedBy,event,division,{match,action,revision:rallyAction?row.revision:revision,outcome,receipt,flag:body.flag,device:body.device,boardRevision:body.boardRevision,rally:body.rally},kind,Boolean(row.state.standaloneKnockout),account);
  if(!updated.ok)return updated;
  const [fresh]=await assignments(account,{event,division,match});
  return fresh?{ok:true as const,match:serialise(fresh)}:fail(404,"This match is no longer assigned to you.");
}
