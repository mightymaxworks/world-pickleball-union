import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {createRotationRun,changeRotationRun,rotationRunIssue,type RotationRun,type RotationCommand,type RotationRunResult} from "./rotation-run.ts";
import type {RotationInput} from "./rotational-doubles.ts";
import type {RotationTieBreak} from "./rotation-standings.ts";
import type {ScoreFormat} from "./round-robin.ts";

// Internal private draft repository only. Not reachable from an HTTP route.
// Eligibility deliberately requires an explicit new-format division; existing
// singles, fixed doubles and team records cannot enter the rotation store.
// Event Studio stores the draft at the root; only published_json wraps programme.
const divisionScope=`AND (SELECT count(*) FROM json_each(e.draft_json,'$.divisions') d
 WHERE json_extract(d.value,'$.id')=? AND json_extract(d.value,'$.kind')='rotational-doubles'
 AND json_extract(d.value,'$.format')='rotational-doubles')=1`;
const scope=`e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")} ${divisionScope}`;
type DraftResult=RotationRunResult|{status:"unavailable";reason:string};
const unavailable:DraftResult={status:"unavailable",reason:"Rotation draft or organiser access unavailable."};
const conflict:DraftResult={status:"conflict",reason:"The event or rotation changed. Reload before saving."};
async function ready(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_rotation_drafts','wpu_rotation_draft_audit')");
 return r?.n===2;
}
function decode(raw:unknown):RotationRun|undefined{
 if(typeof raw!=="string"||raw.length>750000)return;
 try{const run=JSON.parse(raw) as RotationRun;return rotationRunIssue(run)?undefined:run;}catch{return undefined;}
}
export async function loadRotationDraft(account:string,event:string,division:string,eventRevision:number):Promise<RotationRun|undefined>{
 if(!await ready())return;
 const [row]=await queryD1(`SELECT r.state_json FROM wpu_rotation_drafts r JOIN wpu_studio_events e ON e.id=r.event_id
 WHERE r.division_id=? AND r.event_revision=e.revision AND ${scope}`,[division,event,eventRevision,account,division]);
 return decode(row?.state_json);
}
export async function initialiseRotationDraft(account:string,event:string,division:string,eventRevision:number,input:RotationInput,
 scoring:ScoreFormat,tieBreaks?:readonly RotationTieBreak[]):Promise<DraftResult>{
 if(!await ready())return unavailable;
 const [allowed]=await queryD1(`SELECT e.id FROM wpu_studio_events e WHERE ${scope}`,[event,eventRevision,account,division]);
 if(!allowed)return unavailable;
 // A later integration must supply the validated roster and enforce shared
 // scheduling and official policy. This internal repository does not grant
 // registration/publication rights or create official ranking results.
 const result=createRotationRun(input,scoring,tieBreaks);
 if(result.status!=="ready")return result;
 const [saved]=await queryD1(`INSERT INTO wpu_rotation_drafts(event_id,division_id,event_revision,revision,state_json,actor_account_id,action,detail_json)
 SELECT e.id,?,e.revision,1,?,?,'create',? FROM wpu_studio_events e WHERE ${scope}
 ON CONFLICT(event_id,division_id) DO NOTHING RETURNING revision`,[division,JSON.stringify(result.run),account,JSON.stringify(result.audit),event,eventRevision,account,division]);
 return saved?result:conflict;
}
export async function updateRotationDraft(account:string,event:string,division:string,eventRevision:number,
 expectedRevision:number,command:RotationCommand):Promise<DraftResult>{
 const current=await loadRotationDraft(account,event,division,eventRevision);
 if(!current)return unavailable;
 const result=changeRotationRun(current,expectedRevision,command);
 if(result.status!=="ready")return result;
 const [saved]=await queryD1(`UPDATE wpu_rotation_drafts SET revision=?,state_json=?,actor_account_id=?,action=?,detail_json=?
 WHERE event_id=? AND division_id=? AND revision=? AND event_revision=? AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE ${scope}) RETURNING revision`,
 [result.run.revision,JSON.stringify(result.run),account,result.audit.action,JSON.stringify(result.audit),event,division,expectedRevision,eventRevision,event,eventRevision,account,division]);
 return saved?result:conflict;
}
