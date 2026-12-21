import {createHash} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {rotationCourtGuardSQL,parseRotationActiveBookings} from "../scheduling/rotation-court-lease.ts";
import {loadRotationSchedulingState} from "./rotation-draft-service.ts";
import {externalBookingPlayerKeys,passportSource} from "../scheduling/participant-overlap.ts";
import type {CourtBooking} from "../scheduling/shared-courts.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";

// The private snapshot is never returned to a client. Use the same SQL
// expression at read and write time so changes between them reject the save.
const liveGuard="(SELECT json_group_array(json_array(division_id,revision)) FROM (SELECT division_id,revision FROM wpu_tournament_runs WHERE event_id=e.id ORDER BY division_id))";
const teamGuard="COALESCE((SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id),0)";
const snapshot=`json_array(e.revision,p.revision,p.plan_json,r.revision,r.state_json,r.roster_digest,${liveGuard},${teamGuard},${rotationCourtGuardSQL("e.id")},
 (SELECT json_group_array(json_array(division_id,receipt,entries_json)) FROM (SELECT division_id,receipt,entries_json FROM wpu_event_external_rosters WHERE event_id=e.id ORDER BY division_id)),
 (SELECT json_group_array(json_array(id,lead_id,partner_id,status)) FROM (SELECT id,lead_id,partner_id,status FROM wpu_event_entries WHERE event_id=e.id ORDER BY id)),
 (SELECT json_group_array(json_array(division_id,event_date,time_zone,division_json)) FROM (SELECT division_id,event_date,time_zone,division_json FROM wpu_event_registration WHERE event_id=e.id ORDER BY division_id)))`;
const from=`FROM wpu_studio_events e JOIN wpu_event_schedule_drafts p ON p.event_id=e.id
 JOIN wpu_rotation_drafts r ON r.event_id=e.id AND r.division_id=? AND r.event_revision=e.revision
 LEFT JOIN wpu_rotation_court_plans c ON c.event_id=e.id AND c.division_id=r.division_id`;
const scope=`e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")}
 AND EXISTS(SELECT 1 FROM json_each(e.draft_json,'$.divisions') d WHERE json_extract(d.value,'$.id')=r.division_id
 AND json_extract(d.value,'$.kind')='rotational-doubles' AND json_extract(d.value,'$.format')='rotational-doubles')`;
export async function courtPlanSchemaReady(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('wpu_rotation_court_plans','wpu_rotation_court_plan_audit','wpu_rotation_court_plan_audit_insert','wpu_rotation_court_plan_audit_update')");
 return r?.n===4;
}
export async function courtPlanSnapshot(account:string,event:string,division:string,eventRevision:number){
 const [row]=await queryD1(`SELECT p.revision AS schedule_revision,r.revision AS run_revision,${liveGuard} AS live_guard,
 ${teamGuard} AS team_revision,${rotationCourtGuardSQL("e.id")} AS rotation_guard,json_extract(e.draft_json,'$.timezone') AS timezone,${snapshot} AS snapshot,
 COALESCE(c.revision,0) AS saved_revision,c.source_digest,c.plan_json AS saved_plan
 ${from} WHERE ${scope}`,[division,event,eventRevision,account]);
 if(!row||typeof row.snapshot!=="string"||row.snapshot.length>1_000_000)return;
 return {snapshot:row.snapshot,scheduleRevision:Number(row.schedule_revision),runRevision:Number(row.run_revision),
   liveGuard:String(row.live_guard),teamRevision:Number(row.team_revision),rotationGuard:String(row.rotation_guard),timezone:String(row.timezone??""),
   savedRevision:Number(row.saved_revision),savedDigest:typeof row.source_digest==="string"?row.source_digest:undefined,
   savedPlan:typeof row.saved_plan==="string"?row.saved_plan:undefined};
}
export type CourtSnapshot=NonNullable<Awaited<ReturnType<typeof courtPlanSnapshot>>>;
export type PrivateCourtPlan={courtIds:string[];bookings:{fixture:string;date:string;court:string;courtId?:string;start:number;minutes?:number}[]};
export const sourceDigest=(snapshot:string)=>createHash("sha256").update(snapshot).digest("hex");
export function courtPlanReceipt(event:string,division:string,eventRevision:number,source:CourtSnapshot,plan:PrivateCourtPlan){
 return createHash("sha256").update(JSON.stringify([event,division,eventRevision,sourceDigest(source.snapshot),source.savedRevision,plan])).digest("hex");
}
export async function saveReviewedCourtPlan(account:string,event:string,division:string,eventRevision:number,source:CourtSnapshot,plan:PrivateCourtPlan){
 const json=JSON.stringify(plan),digest=sourceDigest(source.snapshot);
 if(source.savedDigest===digest&&source.savedPlan===json)return false;
 // The first insert and replacement both use an exact compare-and-swap of
 // the prior plan and authoritative source snapshot. The audit is a trigger.
 const [saved]=await queryD1(`INSERT INTO wpu_rotation_court_plans(event_id,division_id,revision,run_revision,event_revision,schedule_revision,source_digest,plan_json,actor_account_id)
 SELECT e.id,r.division_id,1,r.revision,e.revision,p.revision,?,?,? ${from}
 WHERE ${scope} AND ${snapshot}=? AND COALESCE(c.revision,0)=?
 AND NOT EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=e.id AND a.division_id=r.division_id AND a.active=1)
 AND NOT EXISTS(SELECT 1 FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'planned')
 ON CONFLICT(event_id,division_id) DO UPDATE SET revision=wpu_rotation_court_plans.revision+1,run_revision=excluded.run_revision,
 event_revision=excluded.event_revision,schedule_revision=excluded.schedule_revision,source_digest=excluded.source_digest,
 plan_json=excluded.plan_json,actor_account_id=excluded.actor_account_id RETURNING revision`,
 [digest,json,account,division,event,eventRevision,account,source.snapshot,source.savedRevision]);
 return saved?Number(saved.revision):false;
}

// Internal promotion contract: only a recomputed, previously saved private
// plan may be activated, and only while all source evidence remains identical.
// No HTTP route calls it until the reciprocal allocation checks are verified.
export async function activateReviewedCourtPlan(account:string,event:string,division:string,eventRevision:number,source:CourtSnapshot,plan:PrivateCourtPlan,bookings:CourtBooking[]){
 const digest=sourceDigest(source.snapshot),json=JSON.stringify(plan);
 if(!source.savedRevision||source.savedDigest!==digest||source.savedPlan!==json)return false;
 const active=parseRotationActiveBookings(JSON.stringify(bookings),division);
 const bound=await loadRotationSchedulingState(account,event,division,eventRevision);
 if(!bound||bound.run.revision!==source.runRevision)return false;
 const fixtures=bound.run.rounds.flatMap(r=>r.matches);
 if(fixtures.length!==active.length||active.some(b=>{
   const match=fixtures.find(m=>m.id===b.id);
   if(!match||match.status!=="planned")return true;
   const players=[...match.sideA,...match.sideB].flatMap(id=>{
     const p=bound.roster.players.find(x=>x.id===id);
     return p?p.source==="passport"?[p.person,passportSource]:externalBookingPlayerKeys(p.key,p.person):[];
   }).sort();
   return JSON.stringify(players)!==JSON.stringify([...b.players].sort());
 }))return false;
 if(active.some(b=>b.status!=="scheduled"||b.official||b.finishedAt)||JSON.stringify(active.map(b=>({fixture:b.id,date:b.date,court:b.court,courtId:b.courtId,start:b.start,minutes:b.minutes})))!==JSON.stringify(plan.bookings))return false;
 const [archive]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_studio_event_archives'");
 const [row]=await queryD1(`INSERT INTO wpu_rotation_active_allocations(event_id,division_id,revision,active,booking_json,actor_account_id)
 SELECT e.id,r.division_id,1,1,?,? ${from}
 WHERE ${scope} AND ${snapshot}=? AND c.revision=? AND c.source_digest=? AND c.plan_json=?
 AND e.published_json IS NULL AND e.published_revision IS NULL
 ${archive?.ready===1?"AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)":""}
 AND NOT EXISTS (SELECT 1 FROM wpu_studio_event_audit audit WHERE audit.event_id=e.id AND audit.action IN ('published','unpublished'))
 AND NOT EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=e.id AND a.division_id=r.division_id AND a.active=1)
 AND NOT EXISTS(SELECT 1 FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'planned')
 ON CONFLICT(event_id,division_id) DO UPDATE SET revision=wpu_rotation_active_allocations.revision+1,active=1,booking_json=excluded.booking_json,actor_account_id=excluded.actor_account_id
 WHERE wpu_rotation_active_allocations.active=0 RETURNING revision`,
 [JSON.stringify(active),account,division,event,eventRevision,account,source.snapshot,source.savedRevision,digest,json]);
 return row?Number(row.revision):false;
}
export async function releaseUnstartedRotationAllocation(account:string,event:string,division:string,eventRevision:number,expectedRevision:number){
 const [row]=await queryD1(`UPDATE wpu_rotation_active_allocations SET revision=revision+1,active=0,booking_json='[]',actor_account_id=?
 WHERE event_id=? AND division_id=? AND revision=? AND active=1
 AND EXISTS(SELECT 1 ${from} WHERE ${scope}
 AND NOT EXISTS(SELECT 1 FROM json_each(r.state_json,'$.rounds') rr,json_each(rr.value,'$.matches') m WHERE json_extract(m.value,'$.status') IS NOT 'planned'))
 RETURNING revision`,[account,event,division,expectedRevision,division,event,eventRevision,account]);
 return row?Number(row.revision):false;
}

// Only the internal scoring service supplies a prepared result after checking
// reciprocal bookings. The run UPDATE atomically advances the allocation
// via the schema trigger; both audit rows roll back on any rejection.
export async function saveReservedRotationTransition(account:string,event:string,division:string,eventRevision:number,source:CourtSnapshot,
 allocationRevision:number,result:Extract<ReturnType<typeof import("./rotation-live-transition.ts").prepareRotationLiveTransition>,{status:"ready"}>){
 if(result.run.revision!==source.runRevision+1||!["start","score","correct"].includes(result.audit.action))return false;
 const [saved]=await queryD1(`UPDATE wpu_rotation_drafts SET revision=?,state_json=?,actor_account_id=?,action=?,detail_json=?
 WHERE event_id=? AND division_id=? AND revision=?
 AND EXISTS(SELECT 1 ${from} WHERE ${scope} AND ${snapshot}=?)
 AND EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=wpu_rotation_drafts.event_id AND a.division_id=wpu_rotation_drafts.division_id AND a.active=1 AND a.revision=?)
 RETURNING revision`,[result.run.revision,JSON.stringify(result.run),account,result.audit.action,JSON.stringify({...result.audit,allocationRevision,finishedAt:result.finishedAt}),
 event,division,source.runRevision,division,event,eventRevision,account,source.snapshot,allocationRevision]);
 return saved?Number(saved.revision):false;
}
