import { matchReference } from "../tournaments/match-reference.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { pilotEventSQL } from "../events/tournament-test-event.ts";
import { timeText } from "../scheduling/planner.ts";
import { teamBookings } from "../scheduling/shared-courts.ts";
import { queryD1 } from "../supporters-db.ts";
import type { OfficialFixture } from "../tournaments/official-reporting.ts";
import { replayRallies } from "../tournaments/rally-score.ts";
import { slotName } from "./fixture.ts";
import { deserializePrivateRun, RunError } from "./private-run.ts";
import { changePrivateTeamRun } from "./private-service.ts";
import { teamRallyConfig } from "./team-officiating.ts";

export const teamOfficialKey=(id:string)=>id.startsWith("team-line-");

async function assignments(account:string,target?:{event:string;division:string;match:string}){
  const rows=await queryD1(`SELECT e.id AS event,e.slug,s.revision,s.state_json,
    json_extract(e.published_json,'$.programme.title') AS title,json_extract(e.published_json,'$.programme.timezone') AS timezone,
    json_extract(d.value,'$.id') AS division,json_extract(d.value,'$.name') AS division_name,
    json_extract(f.value,'$.id') AS fixture, line.key AS slot,a.person_id
    FROM wpu_private_team_editions s JOIN wpu_studio_events e ON e.id=s.event_id
    JOIN wpu_accounts a ON a.id=? AND a.status='active'
    JOIN json_each(e.published_json,'$.programme.divisions') d
    JOIN json_each(s.state_json,'$.tournament.fixtures') f
    JOIN json_each(f.value,'$.state.officiating') line
    WHERE ${pilotEventSQL("e.id")} AND json_extract(d.value,'$.kind')='team'
      AND json_extract(line.value,'$.assigned.account')=a.id
      AND EXISTS(SELECT 1 FROM wpu_auth_emails h WHERE h.account_id=a.id AND h.verified_at IS NOT NULL)
      AND ${organiserPredicate("e.organisation_id","json_extract(line.value,'$.assigned.assignedBy')")}
      AND s.revision=(SELECT max(p.revision) FROM wpu_private_team_editions p WHERE p.event_id=e.id)
      ${target?"AND e.id=? AND json_extract(d.value,'$.id')=? AND 'team-line-'||json_extract(f.value,'$.id')||'_'||line.key=?":""}
    ORDER BY json_extract(f.value,'$.state.verified') IS 1, e.id,fixture,slot LIMIT 60`,
  [account,...(target?[target.event,target.division,target.match]:[])]);
  const states=new Map<string,ReturnType<typeof deserializePrivateRun>>();
  return rows.flatMap(row=>{
    const event=String(row.event);
    if(!states.has(event))states.set(event,deserializePrivateRun(String(row.state_json)));
    const run=states.get(event)!;
    const fixture=run.tournament?.fixtures.find(f=>f.id===row.fixture);
    const state=fixture?.state;
    const slot=state?.rules.slots.find(m=>m.id===row.slot);
    if(!fixture||!state||!slot||!state.locked)return [];
    const booking=teamBookings(run).find(b=>b.id===fixture.id+"/"+slot.id);
    const line=state.officiating?.[slot.id];
    if(!booking||!line?.assigned||booking.players.includes(String(row.person_id)))return [];
    const names=(["a","b"] as const).map(side=>state.submitted[side]?.[slot.id]
      ?.map(id=>state.sides[side].players.find(p=>p.id===id)?.name).join(" / ")??state.sides[side].name) as [string,string];
    const config=teamRallyConfig(slot), log=line.rally;
    const board=log?replayRallies(config,log.events.map(x=>x.value)):null;
    const outcome=state.scores[slot.id], finishedAt=state.finishedAt?.[slot.id];
    const match:OfficialFixture={event,division:String(row.division),title:String(row.title),revision:Number(row.revision),
      divisionName:String(row.division_name)+" · "+slotName(slot),id:"team-line-"+fixture.id+"_"+slot.id,day:booking.date,
      matchCode:matchReference(String(row.slug),String(row.division),booking.id),timezone:String(row.timezone),court:booking.court,time:timeText(booking.start),names,
      status:outcome?"verified":line.report?"reported":finishedAt?"court-free":state.started.includes(slot.id)?"playing":"upcoming",
      pointScoring:true,gameRules:config.rules,format:config.bestOf,doubles:config.doubles,outcome,finishedAt,startedAt:undefined,
      rally:board&&log?{board,revision:log.revision,held:!!log.device,canUndo:board.canUndo}:undefined,
      note:line.note,flag:line.flag,report:line.report?.outcome};
    return [{match,fixture:fixture.id,slot:slot.id,line,assigned:line.assigned,person:String(row.person_id)}];
  });
}

export async function teamOfficialFixtures(account:string){
  const [schema]=await queryD1("SELECT 1 AS available FROM sqlite_master WHERE type='table' AND name='wpu_private_team_editions'");
  return schema?(await assignments(account)).map(row=>row.match):[];
}

export async function changeTeamOfficialFixture(account:string,target:{event:string;division:string;match:string},body:Record<string,unknown>){
  const fail=(status:number,error:string)=>({ok:false as const,status,error});
  const [row]=await assignments(account,target);
  if(!row)return fail(404,"This match is not assigned to you.");
  const rally=typeof body.action==="string"&&body.action.startsWith("rally-");
  const retry=body.action==="official-report"&&(row.line.report?.id===body.receipt||row.line.accepted===body.receipt||row.line.returned===body.receipt);
  if(!rally&&!retry&&body.revision!==row.match.revision)return fail(409,"The match changed. Refresh before retrying.");
  try{
    await changePrivateTeamRun(row.assigned.assignedBy,target.event,{...body,fixture:row.fixture,match:row.slot,revision:row.match.revision},{account,person:row.person});
  }catch(error){
    if(error instanceof RunError)return fail(error.status,error.message);
    throw error;
  }
  const [next]=await assignments(account,target);
  return next?{ok:true as const,match:next.match}:fail(404,"This match is no longer assigned to you.");
}
