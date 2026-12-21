import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {createRotationRun,changeRotationRun,rotationRunIssue,type RotationRun,type RotationCommand,type RotationRunResult} from "./rotation-run.ts";
import {parseRotationRoster} from "./rotation-roster.ts";
import type {RotationInput} from "./rotational-doubles.ts";
import type {RotationTieBreak} from "./rotation-standings.ts";
import type {ScoreFormat} from "./round-robin.ts";

// Private internal only; the format remains unavailable in HTTP/UI until the
// registration, eligibility and shared court/publication gates are complete.
const divisionScope=`AND (SELECT count(*) FROM json_each(e.draft_json,'$.divisions') d
 WHERE json_extract(d.value,'$.id')=? AND json_extract(d.value,'$.kind')='rotational-doubles'
 AND json_extract(d.value,'$.format')='rotational-doubles')=1`;
const scope=`e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")} ${divisionScope}`;
const rosterScope=`EXISTS(SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=e.id AND x.division_id=?
 AND x.receipt=? AND x.entries_json=?)`;
type DraftResult=RotationRunResult|{status:"unavailable";reason:string};
const unavailable:DraftResult={status:"unavailable",reason:"Rotation draft or organiser access unavailable."};
const conflict:DraftResult={status:"conflict",reason:"The event or rotation changed. Reload before saving."};
async function ready(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_rotation_drafts','wpu_rotation_draft_audit','wpu_event_external_rosters')");
 return r?.n===3;
}
function decode(raw:unknown):RotationRun|undefined{
 if(typeof raw!=="string"||raw.length>750000)return;
 try{const run=JSON.parse(raw) as RotationRun;return rotationRunIssue(run)?undefined:run;}catch{return undefined;}
}
async function savedRoster(account:string,event:string,division:string,eventRevision:number){
 const [r]=await queryD1(`SELECT x.receipt,x.entries_json,json_extract(d.value,'$.capacity') AS capacity
 FROM wpu_studio_events e JOIN wpu_event_external_rosters x ON x.event_id=e.id
 JOIN json_each(e.draft_json,'$.divisions') d ON json_extract(d.value,'$.id')=x.division_id
 WHERE x.division_id=? AND ${scope}`,[division,event,eventRevision,account,division]);
 if(!r||typeof r.receipt!=="string"||!r.receipt||typeof r.entries_json!=="string")return;
 const parsed=parseRotationRoster(r.entries_json,r.capacity);
 if(parsed)return {...parsed,receipt:r.receipt,raw:r.entries_json};
}
async function loadBound(account:string,event:string,division:string,eventRevision:number){
 if(!await ready())return;
 const roster=await savedRoster(account,event,division,eventRevision);
 if(!roster)return;
 const [row]=await queryD1(`SELECT r.state_json,r.roster_digest FROM wpu_rotation_drafts r JOIN wpu_studio_events e ON e.id=r.event_id
 WHERE r.division_id=? AND r.event_revision=e.revision AND r.roster_receipt=? AND ${scope} AND ${rosterScope}`,
 [division,roster.receipt,event,eventRevision,account,division,division,roster.receipt,roster.raw]);
 if(row?.roster_digest!==roster.digest)return;
 const run=decode(row?.state_json);
 if(!run||JSON.stringify(run.players)!==JSON.stringify(roster.players.map(p=>p.id)))return;
 return {run,roster};
}
export async function loadRotationDraft(account:string,event:string,division:string,eventRevision:number):Promise<RotationRun|undefined>{
 return (await loadBound(account,event,division,eventRevision))?.run;
}
export async function initialiseRotationDraft(account:string,event:string,division:string,eventRevision:number,input:Omit<RotationInput,"players">,
 scoring:ScoreFormat,tieBreaks?:readonly RotationTieBreak[]):Promise<DraftResult>{
 if(!await ready())return unavailable;
 const roster=await savedRoster(account,event,division,eventRevision);
 if(!roster)return unavailable;
 const result=createRotationRun({...input,players:roster.players.map(p=>p.id)},scoring,tieBreaks);
 if(result.status!=="ready")return result;
 const [saved]=await queryD1(`INSERT INTO wpu_rotation_drafts(event_id,division_id,event_revision,roster_receipt,roster_digest,revision,state_json,actor_account_id,action,detail_json)
 SELECT e.id,?,e.revision,?,?,1,?,?,'create',? FROM wpu_studio_events e WHERE ${scope} AND ${rosterScope}
 ON CONFLICT(event_id,division_id) DO NOTHING RETURNING revision`,[division,roster.receipt,roster.digest,JSON.stringify(result.run),account,JSON.stringify(result.audit),event,eventRevision,account,division,division,roster.receipt,roster.raw]);
 return saved?result:conflict;
}
export async function updateRotationDraft(account:string,event:string,division:string,eventRevision:number,
 expectedRevision:number,command:RotationCommand):Promise<DraftResult>{
 const current=await loadBound(account,event,division,eventRevision);
 if(!current)return unavailable;
 const result=changeRotationRun(current.run,expectedRevision,command);
 if(result.status!=="ready")return result;
 const {roster}=current;
 const [saved]=await queryD1(`UPDATE wpu_rotation_drafts SET revision=?,state_json=?,actor_account_id=?,action=?,detail_json=?
 WHERE event_id=? AND division_id=? AND revision=? AND event_revision=? AND roster_receipt=? AND roster_digest=?
 AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE ${scope} AND ${rosterScope}) RETURNING revision`,
 [result.run.revision,JSON.stringify(result.run),account,result.audit.action,JSON.stringify(result.audit),event,division,expectedRevision,eventRevision,roster.receipt,roster.digest,event,eventRevision,account,division,division,roster.receipt,roster.raw]);
 return saved?result:conflict;
}
