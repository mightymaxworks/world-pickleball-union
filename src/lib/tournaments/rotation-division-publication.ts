import {createHash} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {verifiedRotationSnapshot,type VerifiedRotationResult} from "./rotation-result-projection.ts";
import type {ReservedRotationDesk} from "./rotation-score-desk.ts";

const invalid=(reason:string)=>({status:"invalid" as const,reason});
const conflict=(reason:string)=>({status:"conflict" as const,reason});
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
// Scope one selected division, rather than tying publication to ongoing
// scoring or publication in other divisions. Include exact saved roster,
// run, court lease and previous immutable edition; none leave the server.
const source=`json_array(e.revision,e.draft_json,e.published_json,r.revision,r.state_json,r.roster_receipt,r.roster_digest,a.revision,a.active,a.booking_json,x.receipt,x.entries_json,p.edition,p.action,p.receipt,p.result_json)`;
const joins=`FROM wpu_studio_events e
 JOIN wpu_rotation_drafts r ON r.event_id=e.id AND r.division_id=? AND r.event_revision=e.revision
 JOIN wpu_rotation_active_allocations a ON a.event_id=r.event_id AND a.division_id=r.division_id AND a.active=1
 LEFT JOIN wpu_event_external_rosters x ON x.event_id=r.event_id AND x.division_id=r.division_id
 LEFT JOIN wpu_rotation_division_result_latest p ON p.event_id=r.event_id AND p.division_id=r.division_id`;
const programmeScope=`e.id=? AND e.revision=? AND e.published_revision=e.revision AND json_extract(e.published_json,'$.mixedRotationProgrammeVersion')=1 AND json_extract(e.published_json,'$.rotationVerifiedVersion') IS NULL
 AND ${organiserPredicate("e.organisation_id")} AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives h WHERE h.event_id=e.id)`;
const divisionScope=programmeScope+` AND (SELECT COUNT(*) FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.id')=r.division_id AND json_extract(d.value,'$.kind')='rotational-doubles')=1`;

export async function mixedRotationPublicationReady(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE (type='table' AND name='wpu_rotation_division_result_editions') OR (type='view' AND name IN ('wpu_rotation_division_public_results','wpu_rotation_division_result_latest')) OR (type='trigger' AND name IN ('wpu_rotation_division_result_edition_source','wpu_rotation_division_result_run_lock','wpu_rotation_division_result_allocation_lock'))");
 return r?.n===6;
}
export async function mixedRotationProgrammeReady(){
 if(!await mixedRotationPublicationReady())return false;
 const [r]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='trigger' AND name='wpu_rotation_mixed_programme_guard'");
 return r?.ready===1;
}
export async function hasMixedRotationProgramme(account:string,event:string,revision:number){
 if(!await mixedRotationPublicationReady())return false;
 const [r]=await queryD1(`SELECT 1 AS ready FROM wpu_studio_events e WHERE ${programmeScope}`,[event,revision,account]);
 return r?.ready===1;
}
type DeskLoader=(account:string,event:string,division:string,revision:number)=>Promise<ReservedRotationDesk|{status:string}>;

async function read(account:string,event:string,division:string,revision:number){
 if(!await mixedRotationPublicationReady())return;
 const [row]=await queryD1(`SELECT e.slug,r.revision AS run_revision,a.revision AS allocation_revision,p.edition,p.action,p.event_revision AS prior_event_revision,p.run_revision AS prior_run_revision,p.allocation_revision AS prior_allocation_revision,
 (SELECT json_extract(d.value,'$.name') FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.id')=r.division_id) AS division_name,${source} AS source ${joins} WHERE ${divisionScope}`,[division,event,revision,account]);
 if(!row||typeof row.source!=="string"||typeof row.slug!=="string"||typeof row.division_name!=="string"||typeof row.run_revision!=="number"||typeof row.allocation_revision!=="number"||!Number.isSafeInteger(row.run_revision)||!Number.isSafeInteger(row.allocation_revision))return;
 return {source:row.source,slug:row.slug,division_name:row.division_name,run_revision:row.run_revision,allocation_revision:row.allocation_revision,edition:typeof row.edition==="number"?row.edition:0,action:row.action,prior_event_revision:row.prior_event_revision,prior_run_revision:row.prior_run_revision,prior_allocation_revision:row.prior_allocation_revision};
}

/** Server-only coordinator. The real service supplies reservedRotationDesk;
 * the isolated D1 test can supply a fictional completed desk. No request can
 * provide scores, the projection or a database write payload. */
export function createMixedRotationPublication(loadDesk:DeskLoader){
 async function prepare(account:string,event:string,division:string,revision:number){
  const state=await read(account,event,division,revision);
  if(!state)return invalid("Publish the mixed event programme, reserve courts and select a rotation division first.");
  const url="/events/"+state.slug+"/results/"+division;
  const edition=state.edition+1;
  if(state.action==="publish"){
   if(state.prior_event_revision!==revision||state.prior_run_revision!==state.run_revision||state.prior_allocation_revision!==state.allocation_revision)return conflict("The published division source changed. Contact the organiser support desk.");
   return {status:"published" as const,url,source:state.source,edition,runRevision:state.run_revision,allocationRevision:state.allocation_revision,receipt:hash(["withdraw",event,division,revision,edition,state.source])};
  }
  const desk=await loadDesk(account,event,division,revision);
  if(desk.status!=="ready"||!("rounds" in desk))return invalid("Reserve courts and complete the selected rotation division before publication.");
  const result=verifiedRotationSnapshot(division,desk);
  if(!result)return invalid("Complete all matches in this division before publishing final results.");
  if(result.runRevision!==state.run_revision||result.allocationRevision!==state.allocation_revision)return conflict("The score or court reservation changed. Review the results again.");
  const snapshot=JSON.stringify(result);
  if(new TextEncoder().encode(snapshot).length>750000)return invalid("The result snapshot is too large to publish safely.");
  if((await read(account,event,division,revision))?.source!==state.source)return conflict("Results changed. Review the final results again.");
  return {status:"review" as const,url,source:state.source,edition,runRevision:state.run_revision,allocationRevision:state.allocation_revision,snapshot,receipt:hash(["publish",event,division,revision,edition,state.source,snapshot]),divisions:[{id:division,name:state.division_name,matches:result.totalMatches,players:result.standings.length}]};
 }
 async function review(account:string,event:string,division:string,revision:number){
  const result=await prepare(account,event,division,revision);
  if(result.status==="review")return {status:result.status,receipt:result.receipt,divisions:result.divisions};
  if(result.status==="published")return {status:result.status,receipt:result.receipt,url:result.url};
  return result;
 }
 async function change(account:string,event:string,division:string,revision:number,token:string,withdraw=false){
  const result=await prepare(account,event,division,revision);
  if(result.status!==(withdraw?"published":"review")||!("receipt" in result)||result.receipt!==token)return conflict("The publication review changed. Review again.");
  const snapshot=result.status==="review"?result.snapshot:null;
  // INSERT ... SELECT makes the edition compare-and-swap atomic, with the
  // database trigger as an independent final check. No programme update.
  try{
   const [saved]=await queryD1(`INSERT INTO wpu_rotation_division_result_editions(event_id,division_id,edition,action,event_revision,run_revision,allocation_revision,receipt,result_json,actor_account_id)
   SELECT e.id,r.division_id,?,?,e.revision,r.revision,a.revision,?,?,? ${joins} WHERE ${divisionScope} AND ${source}=? RETURNING edition`,[result.edition,withdraw?"withdraw":"publish",token,snapshot,account,division,event,revision,account,result.source]);
   return saved?{status:withdraw?"withdrawn" as const:"published" as const,url:result.url}:conflict("Results changed. Nothing was published.");
  }catch(error){
   if(error instanceof Error&&/stale rotation result edition|rotation result source incomplete or changed|rotation result organiser scope unavailable|UNIQUE constraint failed/.test(error.message))return conflict("Results changed. Nothing was published.");
   throw error;
  }
 }
 return {review,change};
}

export async function readMixedRotationResults(slug:string){
 if(!await mixedRotationPublicationReady())return [];
 const rows=await queryD1(`SELECT p.division_id,p.result_json,e.published_json FROM wpu_rotation_division_public_results p JOIN wpu_studio_events e ON e.id=p.event_id WHERE p.slug=? AND json_extract(e.published_json,'$.mixedRotationProgrammeVersion')=1`,[slug]);
 return rows.flatMap(row=>{
  try{
   const programme=JSON.parse(String(row.published_json)).programme,result=JSON.parse(String(row.result_json)) as VerifiedRotationResult;
   const division=programme?.divisions?.find((d:{id:string;kind:string})=>d.id===row.division_id&&d.kind==="rotational-doubles");
   if(!division||typeof division.name!=="string"||typeof programme.title!=="string"||typeof programme.date!=="string"||result.division!==row.division_id||!Array.isArray(result.standings)||!Array.isArray(result.rounds))return [];
   return [{title:programme.title as string,eventDate:programme.date as string,name:division.name as string,result}];
  }catch{return [];}
 });
}
