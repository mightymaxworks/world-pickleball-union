import {createHash} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {createRotationRun,changeRotationRun,rotationRunIssue,type RotationRun,type RotationCommand,type RotationRunResult} from "./rotation-run.ts";
import {parseRotationRoster} from "./rotation-roster.ts";
import {previewSavedRotation} from "./rotation-preview.ts";
import {parseRotationConfig,rotationTieBreaks} from "../events/rotation-config.ts";

// Private run storage. Saved division rules and saved organiser roster are
// authoritative. No route applies court bookings or publishes results yet.
const divisionScope=`AND (SELECT count(*) FROM json_each(e.draft_json,'$.divisions') d
 WHERE json_extract(d.value,'$.id')=? AND json_extract(d.value,'$.kind')='rotational-doubles'
 AND json_extract(d.value,'$.format')='rotational-doubles')=1`;
const scope=`e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")} ${divisionScope}`;
const rosterScope=`EXISTS(SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=e.id AND x.division_id=?
 AND x.receipt=? AND x.entries_json=?)`;
type DraftFailure=Exclude<RotationRunResult,{status:"ready"}>|{status:"unavailable";reason:string};
type DraftResult=RotationRunResult|DraftFailure;
const unavailable:DraftFailure={status:"unavailable",reason:"Rotation draft or organiser access unavailable."};
const conflict:DraftFailure={status:"conflict",reason:"The event or rotation changed. Reload before saving."};
async function ready(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_rotation_drafts','wpu_rotation_draft_audit','wpu_event_external_rosters')");
 return r?.n===3;
}
function decode(raw:unknown):RotationRun|undefined{
 if(typeof raw!=="string"||raw.length>750000)return;
 try{const run=JSON.parse(raw) as RotationRun;return rotationRunIssue(run)?undefined:run;}catch{return undefined;}
}
async function savedRoster(account:string,event:string,division:string,eventRevision:number){
 const [r]=await queryD1(`SELECT x.receipt,x.entries_json,json_extract(d.value,'$.capacity') AS capacity,json_extract(d.value,'$.rotation') AS configuration
 FROM wpu_studio_events e JOIN wpu_event_external_rosters x ON x.event_id=e.id
 JOIN json_each(e.draft_json,'$.divisions') d ON json_extract(d.value,'$.id')=x.division_id
 WHERE x.division_id=? AND ${scope}`,[division,event,eventRevision,account,division]);
 if(!r||typeof r.receipt!=="string"||!r.receipt||typeof r.entries_json!=="string")return;
 const parsed=parseRotationRoster(r.entries_json,r.capacity);
 let config;try{config=parseRotationConfig(JSON.parse(String(r.configuration)));}catch{return;}
 if(parsed&&config)return {...parsed,config,capacity:r.capacity,receipt:r.receipt,raw:r.entries_json};
}
export async function previewRotationDraft(account:string,event:string,division:string,eventRevision:number){
 const roster=await savedRoster(account,event,division,eventRevision);
 return roster?previewSavedRotation(roster.raw,roster.capacity,roster.config):unavailable;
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
 if(!run||JSON.stringify(run.players)!==JSON.stringify(roster.players.map(p=>p.id))||run.courts!==roster.config.courts||run.rounds.length!==roster.config.rounds||JSON.stringify(run.scoring)!==JSON.stringify(roster.config.scoring)||JSON.stringify(run.tieBreaks)!==JSON.stringify(rotationTieBreaks(roster.config)))return;
 return {run,roster};
}
export async function loadRotationSchedulingState(account:string,event:string,division:string,eventRevision:number){
 return loadBound(account,event,division,eventRevision);
}
export async function loadRotationDraft(account:string,event:string,division:string,eventRevision:number):Promise<RotationRun|undefined>{
 return (await loadBound(account,event,division,eventRevision))?.run;
}
export async function initialiseRotationDraft(account:string,event:string,division:string,eventRevision:number):Promise<DraftResult>{
 if(!await ready())return unavailable;
 const roster=await savedRoster(account,event,division,eventRevision);
 if(!roster)return unavailable;
 const result=createRotationRun({courts:roster.config.courts,rounds:roster.config.rounds,players:roster.players.map(p=>p.id)},roster.config.scoring,rotationTieBreaks(roster.config));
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

// A reviewed plan is distinct from booked courts or a live tournament. The
// receipt binds the exact persisted inputs and the proposed fixtures; no
// caller-supplied roster, configuration or fixture JSON is ever accepted.
const planReceipt=(event:string,division:string,eventRevision:number,roster:NonNullable<Awaited<ReturnType<typeof savedRoster>>>,run:RotationRun)=>
 createHash("sha256").update(JSON.stringify([event,division,eventRevision,roster.receipt,roster.digest,run])).digest("hex");
const allPlanned=(run:RotationRun)=>run.rounds.every(r=>r.matches.every(m=>m.status==="planned"));
async function planRow(account:string,event:string,division:string,eventRevision:number){
 const [row]=await queryD1(`SELECT r.revision,r.event_revision,r.roster_receipt,r.roster_digest,r.state_json
 FROM wpu_studio_events e JOIN wpu_rotation_drafts r ON r.event_id=e.id
 WHERE r.division_id=? AND ${scope}`,[division,event,eventRevision,account,division]);
 return row;
}
function generatedPlan(roster:NonNullable<Awaited<ReturnType<typeof savedRoster>>>){
 return createRotationRun({courts:roster.config.courts,rounds:roster.config.rounds,players:roster.players.map(p=>p.id)},roster.config.scoring,rotationTieBreaks(roster.config));
}
export async function reviewRotationPlan(account:string,event:string,division:string,eventRevision:number){
 const roster=await savedRoster(account,event,division,eventRevision);
 if(!roster)return unavailable;
 const preview=previewSavedRotation(roster.raw,roster.capacity,roster.config);
 if(preview.status!=="ready")return preview;
 if(!await ready())return {...preview,plan:{status:"unavailable" as const}};
 const row=await planRow(account,event,division,eventRevision);
 const old=row?decode(row.state_json):undefined;
 if(row&&!old)return {...preview,plan:{status:"locked" as const}};
 if(old&&!allPlanned(old))return {...preview,plan:{status:"locked" as const}};
 const generated=generatedPlan(roster);
 if(generated.status!=="ready")return generated;
 if(old&&row.event_revision===eventRevision&&row.roster_receipt===roster.receipt&&row.roster_digest===roster.digest&&
   JSON.stringify({...old,revision:1})===JSON.stringify(generated.run))
   return {...preview,plan:{status:"saved" as const,revision:old.revision}};
 return {...preview,plan:{status:"review" as const,revision:old?.revision??0,receipt:planReceipt(event,division,eventRevision,roster,generated.run)}};
}
export async function confirmRotationPlan(account:string,event:string,division:string,eventRevision:number,expectedRevision:number,receipt:string):Promise<DraftFailure|{status:"saved";revision:number}>{
 if(!await ready())return unavailable;
 const roster=await savedRoster(account,event,division,eventRevision);
 if(!roster)return unavailable;
 const generated=generatedPlan(roster);
 if(generated.status!=="ready")return generated;
 if(planReceipt(event,division,eventRevision,roster,generated.run)!==receipt)return conflict;
 const row=await planRow(account,event,division,eventRevision);
 if(!row){
   if(expectedRevision!==0)return conflict;
   const [saved]=await queryD1(`INSERT INTO wpu_rotation_drafts(event_id,division_id,event_revision,roster_receipt,roster_digest,revision,state_json,actor_account_id,action,detail_json)
 SELECT e.id,?,e.revision,?,?,1,?,?,'create',? FROM wpu_studio_events e WHERE ${scope} AND ${rosterScope}
 ON CONFLICT(event_id,division_id) DO NOTHING RETURNING revision`,[division,roster.receipt,roster.digest,JSON.stringify(generated.run),account,JSON.stringify({action:"create",receipt}),event,eventRevision,account,division,division,roster.receipt,roster.raw]);
   return saved?{status:"saved" as const,revision:1}:conflict;
 }
 const old=decode(row.state_json);
 if(!old||old.revision!==expectedRevision||!allPlanned(old))return conflict;
 if(row.event_revision===eventRevision&&row.roster_receipt===roster.receipt&&row.roster_digest===roster.digest&&JSON.stringify({...old,revision:1})===JSON.stringify(generated.run))return conflict;
 const next={...generated.run,revision:old.revision+1};
 // Compare exact older state plus current event/roster in the write. The
 // schema separately rejects any replan that would discard started play.
 const [saved]=await queryD1(`UPDATE wpu_rotation_drafts SET event_revision=?,roster_receipt=?,roster_digest=?,revision=?,state_json=?,actor_account_id=?,action='replan',detail_json=?
 WHERE event_id=? AND division_id=? AND revision=? AND state_json=?
 AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE ${scope} AND ${rosterScope}) RETURNING revision`,
 [eventRevision,roster.receipt,roster.digest,next.revision,JSON.stringify(next),account,JSON.stringify({action:"replan",receipt,previousEventRevision:row.event_revision,previousRosterDigest:row.roster_digest}),event,division,expectedRevision,row.state_json,event,eventRevision,account,division,division,roster.receipt,roster.raw]);
 return saved?{status:"saved" as const,revision:next.revision}:conflict;
}
