import {isManagedPilotEvent,isTeamAcceptanceEvent} from "../events/tournament-test-event.ts";
import { createHash } from "node:crypto";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { queryD1 } from "../supporters-db.ts";
import { closeoutBlock, type EventCloseout, type EventCloseoutBasis } from "./event-closeout.ts";

// One database snapshot, using the published programme rather than the currently selected
// division or the eligible Live desk list. An unsupported published division remains visible.
const snapshot=(teams:boolean,standalone=false)=>{
const team=teams?`json_extract(d.value,'$.kind')='team' AND
    (SELECT COUNT(*) FROM json_each(e.published_json,'$.programme.divisions') item WHERE json_extract(item.value,'$.kind')='team')=1`:"0";
const teamValue=(value:string,other:string)=>teams?`CASE WHEN ${team} THEN ${value} ELSE ${other} END`:other;
return `WITH event AS (
  SELECT e.id,e.published_revision,e.published_json FROM wpu_studio_events e
  WHERE e.id=? AND ${organiserPredicate("e.organisation_id")}
), divisions AS (
  SELECT ${standalone?"json_remove(":""}json_object(
    'id',json_extract(d.value,'$.id'),'name',json_extract(d.value,'$.name'),
    'kind',json_extract(d.value,'$.kind'),'format',json_extract(d.value,'$.format'),
    ${teams?`'teamPilot',${team},`:""}
    ${standalone?"'standalonePilot',1,":""}
    'registered',${teamValue("s.revision IS NOT NULL","r.division_id IS NOT NULL")},
    'locked',${teamValue("json_type(s.state_json,'$.tournament')='object'","coalesce(json_array_length(x.state_json,'$.pairs'),0)>0")},
    'liveRevision',${teamValue("s.revision","x.revision")},'verifiedRevision',${teamValue("p.revision","x.public_revision")},
    'total',${teamValue("coalesce(json_array_length(s.state_json,'$.tournament.fixtures'),0)","coalesce(json_array_length(x.state_json,'$.matches'),0)")},
    'missingScores',${teamValue(
      "(SELECT count(*) FROM json_each(s.state_json,'$.tournament.fixtures') f WHERE json_extract(f.value,'$.state.verified') IS NOT 1)",
      "(SELECT count(*) FROM json_each(x.state_json,'$.matches') m WHERE json_extract(m.value,'$.outcome') IS NULL)")},
    'missingCourts',(SELECT count(*) FROM json_each(x.state_json,'$.matches') m
      WHERE json_extract(m.value,'$.court') IS NULL AND json_extract(m.value,'$.completedResult') IS NOT 1),
    'drawLocked',${teamValue("p.revision IS NOT NULL","coalesce(json_type(x.state_json,'$.pools.knockout')='object',0)")})
    ${standalone?`, CASE WHEN ${team} THEN '$.__unused' ELSE '$.teamPilot' END,
      CASE WHEN json_extract(d.value,'$.format') IN ('single-elimination','double-elimination') AND json_extract(d.value,'$.kind')<>'team'
      THEN '$.__unused' ELSE '$.standalonePilot' END)`:""} AS division
  FROM event e JOIN json_each(e.published_json,'$.programme.divisions') d
  LEFT JOIN wpu_event_registration r ON r.event_id=e.id AND r.division_id=json_extract(d.value,'$.id')
  LEFT JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
  ${teams?`LEFT JOIN wpu_private_team_editions s ON s.event_id=e.id AND s.revision=(
    SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id AND action<>'stream')
  LEFT JOIN wpu_private_team_editions p ON p.event_id=e.id AND p.revision=(
    SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id AND action='publish-results'
      AND json_extract(state_json,'$.publicTeamResult.division')=json_extract(d.value,'$.id'))`:""}
  ORDER BY CAST(d.key AS INTEGER)
), current AS (
  SELECT e.id,json_object('publication',e.published_revision,'divisions',
    json((SELECT json_group_array(json(division)) FROM divisions))) AS basis_json
  FROM event e
), previous AS (
  SELECT c.edition,c.basis_json,c.signed_at FROM wpu_event_closeouts c
  JOIN event e ON e.id=c.event_id ORDER BY c.edition DESC LIMIT 1
)`;
};

export async function eventCloseoutReady(){
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_event_closeouts'");
  return row?.n===1;
}

async function read(account:string,event:string){
  const [row]=await queryD1(`${snapshot(isTeamAcceptanceEvent(event),isManagedPilotEvent(event))}
    SELECT c.basis_json,p.edition,p.signed_at,p.basis_json AS previous_basis
    FROM current c LEFT JOIN previous p ON 1`,[event,account]);
  if(!row)return null;
  const raw=String(row.basis_json), previous=row.previous_basis?String(row.previous_basis):null;
  const latest=Number(row.edition??0);
  const data=JSON.parse(raw) as EventCloseoutBasis;
  const divisions=data.divisions.map(d=>({...d,block:closeoutBlock(d)}));
  const eventBlock=data.publication===null?"unpublished":!divisions.length?"empty":null;
  const ready=eventBlock===null&&divisions.every(d=>d.block===null);
  const current=previous===raw&&ready;
  const receipt=previous?{edition:latest,signedAt:String(row.signed_at),
    divisions:(JSON.parse(previous) as EventCloseoutBasis).divisions.flatMap(d=>d.verifiedRevision===null?[]:[
      {id:d.id,name:d.name,verifiedRevision:d.verifiedRevision}])}:null;
  const basis=createHash("sha256").update(JSON.stringify([event,raw,latest])).digest("hex");
  const closeout:EventCloseout={divisions,eventBlock,receipt,basis:ready&&!current?basis:null,
    status:current?"closed":receipt?"needs-review":ready?"ready":"blocked"};
  return {closeout,latest,raw};
}

export async function readEventCloseout(account:string,event:string){
  return (await read(account,event))?.closeout??null;
}
export async function signEventCloseout(account:string,event:string,command:Record<string,unknown>):Promise<{status:number;error:string}|{closeout:EventCloseout|null}>{
  if(command.confirmed!==true||typeof command.basis!=="string"||!/^[a-f0-9]{64}$/.test(command.basis))
    return {status:422,error:"Review the verified divisions and confirm the event closeout."} as const;
  const current=await read(account,event);
  if(!current)return {status:404,error:"Tournament not available in your workspace."} as const;
  if(current.closeout.basis!==command.basis)
    return {status:409,error:"Results or sign-off changed. Review the latest event closeout before confirming."} as const;
  // Check the same programme, revisions and latest receipt inside the write.
  const rows=await queryD1(`${snapshot(isTeamAcceptanceEvent(event),isManagedPilotEvent(event))}
    INSERT INTO wpu_event_closeouts(event_id,edition,actor_account_id,basis_json)
    SELECT c.id,?, ?,c.basis_json FROM current c
    WHERE c.basis_json=? AND coalesce((SELECT edition FROM previous),0)=?
    RETURNING edition`,[event,account,current.latest+1,account,current.raw,current.latest]);
  if(!rows.length)return {status:409,error:"Results or sign-off changed. Review the latest event closeout before confirming."} as const;
  return {closeout:await readEventCloseout(account,event)} as const;
}
