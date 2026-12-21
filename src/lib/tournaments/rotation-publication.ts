import {createHash} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {draftSetupIssues,isEventId,isEventSlug,parseDraft,publicProgramme} from "../events/model.ts";
import {reservedRotationDesk} from "./rotation-court-service.ts";
import type {ReservedRotationDesk} from "./rotation-score-desk.ts";

// The public contract is an explicit, immutable, name-only result snapshot.
// Never spread private roster data or the underlying run/lease records.
export function verifiedRotationSnapshot(division:string,desk:ReservedRotationDesk){
 if(desk.totalMatches<1||desk.scoredMatches!==desk.totalMatches||desk.rounds.some(r=>r.matches.some(m=>m.status!=="complete"||!m.games?.length)))return;
 return {division,runRevision:desk.runRevision,allocationRevision:desk.allocationRevision,totalMatches:desk.totalMatches,
   scoring:desk.scoring,tieBreaks:desk.tieBreaks,
   standings:desk.standings.map(p=>({name:p.name,rank:p.rank,played:p.played,wins:p.wins,losses:p.losses,pointsFor:p.pointsFor,pointsAgainst:p.pointsAgainst,pointDifference:p.pointDifference})),
   rounds:desk.rounds.map(r=>({number:r.number,matches:r.matches.map(m=>({id:m.id,sideA:m.sideA,sideB:m.sideB,games:m.games!,court:m.court,date:m.date,start:m.start}))}))};
}
export type VerifiedRotationResult=NonNullable<ReturnType<typeof verifiedRotationSnapshot>>;
const invalid=(reason:string)=>({status:"invalid" as const,reason});
const conflict=(reason:string)=>({status:"conflict" as const,reason});
const guard=`json_array(e.revision,e.draft_json,e.published_json,
 (SELECT json_group_array(json_array(division_id,revision,state_json,roster_digest)) FROM (SELECT division_id,revision,state_json,roster_digest FROM wpu_rotation_drafts WHERE event_id=e.id ORDER BY division_id)),
 (SELECT json_group_array(json_array(division_id,revision,active,booking_json)) FROM (SELECT division_id,revision,active,booking_json FROM wpu_rotation_active_allocations WHERE event_id=e.id ORDER BY division_id)),
 (SELECT json_group_array(json_array(division_id,receipt,entries_json)) FROM (SELECT division_id,receipt,entries_json FROM wpu_event_external_rosters WHERE event_id=e.id ORDER BY division_id)))`;
const scope=`e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")} AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
const receipt=(value:string)=>createHash("sha256").update(value).digest("hex");
async function read(account:string,event:string,revision:number){
 const [row]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='trigger' AND name='wpu_rotation_verified_run_lock'");
 if(row?.ready!==1)return;
 const [state]=await queryD1(`SELECT e.slug,e.draft_json,e.published_json,o.name AS organiser,${guard} AS guard FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id WHERE ${scope}`,[event,revision,account]);
 return state;
}
async function prepared(account:string,event:string,revision:number){
 const state=await read(account,event,revision);
 if(!state||typeof state.guard!=="string")return invalid("Final result publication is not available.");
 const draft=parseDraft(JSON.parse(String(state.draft_json)));
 if(!draft||!draft.divisions.length||draft.divisions.some(d=>d.kind!=="rotational-doubles")||draftSetupIssues(draft).length)return invalid("Final publication currently supports completed rotation-only events. Mixed-format events remain private.");
 const url="/events/"+state.slug;
 if(state.published_json){
   const snapshot=JSON.parse(String(state.published_json));
   return snapshot.rotationVerifiedVersion===1?{status:"published" as const,url,receipt:receipt(state.guard),source:state.guard}:invalid("This event has a different publication.");
 }
 const results:VerifiedRotationResult[]=[];
 for(const division of draft.divisions){
   const desk=await reservedRotationDesk(account,event,division.id,revision);
   if(desk.status!=="ready")return invalid("Reserve courts and complete every rotation division before publication.");
   const result=verifiedRotationSnapshot(division.id,desk);
   if(!result)return invalid("Complete all matches before publishing final results.");
   results.push(result);
 }
 const current=await read(account,event,revision);
 if(current?.guard!==state.guard)return conflict("Results changed. Review the final results again.");
 const snapshot=JSON.stringify({organiser:state.organiser,programme:publicProgramme(draft),rotationVerifiedVersion:1,rotationResults:results});
 if(new TextEncoder().encode(snapshot).length>750000)return invalid("The result snapshot is too large to publish safely.");
 return {status:"review" as const,url,receipt:receipt(JSON.stringify([state.guard,snapshot])),source:state.guard,snapshot,
   divisions:results.map(r=>({id:r.division,name:draft.divisions.find(d=>d.id===r.division)!.name,matches:r.totalMatches,players:r.standings.length}))};
}
export async function reviewRotationPublication(account:string,event:string,revision:number){
 const result=await prepared(account,event,revision);
 if(result.status==="review")return {status:result.status,receipt:result.receipt,divisions:result.divisions};
 if(result.status==="published")return {status:result.status,receipt:result.receipt,url:result.url};
 return result;
}
export async function changeRotationPublication(account:string,event:string,revision:number,token:string,withdraw=false){
 const result=await prepared(account,event,revision);
 if(result.status!==(withdraw?"published":"review")||!("receipt" in result)||result.receipt!==token)return conflict("The publication review changed. Review again.");
 const snapshot=result.status==="review"?result.snapshot:null;
 const [saved]=await queryD1(`UPDATE wpu_studio_events AS e SET published_json=?,published_revision=?,published_at=CASE WHEN ? IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ','now') END,actor_account_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE ${scope} AND ${guard}=? RETURNING id`,[snapshot,withdraw?null:revision,snapshot,account,event,revision,account,result.source]);
 return saved?{status:withdraw?"withdrawn" as const:"published" as const,url:result.url}:conflict("Results changed. Nothing was published.");
}

async function readPublic(slug:string){
 if(!isEventSlug(slug))return;
 const [row]=await queryD1(`SELECT e.published_json FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
 WHERE e.slug=? AND e.published_json IS NOT NULL AND json_extract(e.published_json,'$.rotationVerifiedVersion')=1`,[slug]);
 if(!row)return;
 const snapshot=JSON.parse(String(row.published_json)),draft=parseDraft(snapshot.programme);
 if(!draft||!Array.isArray(snapshot.rotationResults))return;
 const results=snapshot.rotationResults as VerifiedRotationResult[];
 if(results.length!==draft.divisions.length||results.some(r=>!isEventId(r.division)||!draft.divisions.some(d=>d.id===r.division&&d.kind==="rotational-doubles")||!Array.isArray(r.standings)||!Array.isArray(r.rounds)))return;
 return {draft,results};
}
export async function publicRotationResultIds(slug:string){return (await readPublic(slug))?.results.map(r=>r.division)??[];}
export async function publicRotationResult(slug:string,division:string){
 if(!isEventId(division))return;
 const data=await readPublic(slug),result=data?.results.find(r=>r.division===division);
 return data&&result?{title:data.draft.title,eventDate:data.draft.date,name:data.draft.divisions.find(d=>d.id===division)!.name,result}:undefined;
}
