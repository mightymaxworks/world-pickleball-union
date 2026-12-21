import {readRotationCourtLease} from "../scheduling/rotation-court-lease.ts";
import {liveBookingsForTeams,teamBookingsForLive} from "../scheduling/shared-court-service.ts";
import {loadRotationSchedulingState} from "./rotation-draft-service.ts";
import {recommendRotationCourtBookings} from "./rotation-court-preview.ts";
import {courtPlanSchemaReady,courtPlanSnapshot,courtPlanReceipt,sourceDigest,saveReviewedCourtPlan,activateReviewedCourtPlan,type PrivateCourtPlan} from "./rotation-court-persistence.ts";

const failure=(reason:string,status:"invalid"|"conflict"="invalid")=>({status,reason,applyEligible:false as const});
/** Only the court selection comes from the organiser. All other inputs are
 * read from the verified event and shared court state. */
async function buildReview(account:string,event:string,division:string,eventRevision:number,requested:readonly string[]){
 if(!await courtPlanSchemaReady())return failure("Private court plan storage is not available.");
 const initial=await loadRotationSchedulingState(account,event,division,eventRevision);
 if(!initial)return failure("Save the current private rotation plan before suggesting court times.");
 const before=await courtPlanSnapshot(account,event,division,eventRevision);
 if(!before||!before.scheduleRevision)return failure("Save venue courts and match/rest timing in Courts first.");
 const [live,team]=await Promise.all([liveBookingsForTeams(account,event),teamBookingsForLive(event)]);
 const workspace=live.workspace;
 if(!workspace||workspace.eventRevision!==eventRevision||workspace.revision!==before.scheduleRevision||
   live.guard!==before.liveGuard||team.revision!==before.teamRevision||live.rotation.guard!==before.rotationGuard||initial.run.revision!==before.runRevision)
   return failure("The shared court schedule changed. Refresh and try again.","conflict");
 const peers=[...live.bookings,...team.bookings,...live.rotation.bookings];
 if(peers.some(p=>!p.players.length||p.official&&!p.official.person))return failure("An existing match or official has unresolved participants. Review the shared court board first.");
 const plan=workspace.book.plans[0];
 let savedIds:string[]=[];
 if(before.savedPlan){try{const old=JSON.parse(before.savedPlan) as PrivateCourtPlan;if(Array.isArray(old.courtIds))savedIds=old.courtIds.filter(id=>plan.courts.some(c=>c.id===id));}catch{/* old proposal is not authoritative */}}
 const courtIds=requested.length?[...requested]:savedIds.length===initial.run.courts?savedIds:plan.courts.slice(0,initial.run.courts).map(c=>c.id);
 const courts=plan.courts.map(c=>({id:c.id,name:c.name}));
 const result=recommendRotationCourtBookings({division,run:initial.run,plan,courtIds,roster:initial.roster.players,peers,timezone:before.timezone});
 const [after,current,liveAfter,teamAfter]=await Promise.all([courtPlanSnapshot(account,event,division,eventRevision),
   loadRotationSchedulingState(account,event,division,eventRevision),liveBookingsForTeams(account,event),teamBookingsForLive(event)]);
 if(!after||!current||JSON.stringify(before)!==JSON.stringify(after)||
   initial.roster.digest!==current.roster.digest||JSON.stringify(initial.run)!==JSON.stringify(current.run)||
   JSON.stringify(live.bookings)!==JSON.stringify(liveAfter.bookings)||JSON.stringify(team.bookings)!==JSON.stringify(teamAfter.bookings)||
   liveAfter.guard!==before.liveGuard||teamAfter.revision!==before.teamRevision||liveAfter.rotation.guard!==before.rotationGuard||JSON.stringify(live.rotation.bookings)!==JSON.stringify(liveAfter.rotation.bookings)||JSON.stringify(workspace)!==JSON.stringify(liveAfter.workspace))
   return failure("The saved players or court schedule changed. Refresh and try again.","conflict");
 const meta={courts,courtIds,required:initial.run.courts,scheduleRevision:workspace.revision,runRevision:initial.run.revision};
 if(result.status!=="ready")return {...result,...meta};
 // No identity keys or peer bookings leave the service.
 const reviewed:PrivateCourtPlan={courtIds,bookings:result.bookings.map(b=>({fixture:b.id,date:b.date,court:b.court,courtId:b.courtId,start:b.start,minutes:b.minutes}))};
 const alreadySaved=before.savedDigest===sourceDigest(before.snapshot)&&before.savedPlan===JSON.stringify(reviewed);
 const confirmation=alreadySaved?{status:"saved" as const,revision:before.savedRevision,receipt:courtPlanReceipt(event,division,eventRevision,before,reviewed)}:
 {status:"review" as const,revision:before.savedRevision,receipt:courtPlanReceipt(event,division,eventRevision,before,reviewed)};
 return {status:"prepared" as const,source:before,reviewed,activeBookings:result.bookings,view:{...meta,status:"ready" as const,applyEligible:false as const,bookings:reviewed.bookings,confirmation}};
}
export async function reviewRotationCourts(account:string,event:string,division:string,eventRevision:number,requested:readonly string[]){
 const bound=await loadRotationSchedulingState(account,event,division,eventRevision);
 if(bound){
   const lease=await readRotationCourtLease(event);
   const own=lease.bookings.filter(b=>b.division===division);
   if(own.length){
     const row=(JSON.parse(lease.guard) as [string,number,number][]).find(r=>r[0]===division&&r[2]===1);
     const after=await loadRotationSchedulingState(account,event,division,eventRevision);
     const again=await readRotationCourtLease(event);
     if(!row||!after||JSON.stringify(bound)!==JSON.stringify(after)||lease.guard!==again.guard)
       return failure("The reservation changed. Refresh and try again.","conflict");
     return {status:"active" as const,revision:row[1],applyEligible:false as const,
       bookings:own.map(b=>({fixture:b.id,date:b.date,court:b.court,courtId:b.courtId,start:b.start,minutes:b.minutes}))};
   }
 }
 const result=await buildReview(account,event,division,eventRevision,requested);
 return result.status==="prepared"?result.view:result;
}
export async function confirmRotationCourts(account:string,event:string,division:string,eventRevision:number,courtIds:readonly string[],receipt:string,expectedRevision:number){
 const result=await buildReview(account,event,division,eventRevision,courtIds);
 if(result.status!=="prepared")return failure(result.reason,result.status==="conflict"?"conflict":"invalid");
 const {confirmation}=result.view;
 if(confirmation.status!=="review"||confirmation.receipt!==receipt||confirmation.revision!==expectedRevision)
   return failure("The court recommendation changed. Review the latest private plan before saving.","conflict");
 const saved=await saveReviewedCourtPlan(account,event,division,eventRevision,result.source,result.reviewed);
 return saved?{status:"saved" as const,revision:saved,applyEligible:false as const}:failure("The court recommendation changed. Review it again.","conflict");
}

// Internal activation preview/confirmation, not yet available through HTTP.
// Re-run the authoritative court recommendation for every promotion so the
// low-level atomic writer never receives unreviewed client booking data.
export async function reviewRotationActivation(account:string,event:string,division:string,eventRevision:number,courtIds:readonly string[]){
 const result=await buildReview(account,event,division,eventRevision,courtIds);
 if(result.status!=="prepared")return failure(result.reason);
 if(result.view.confirmation.status!=="saved")return failure("Save the current private court plan before activating it.");
 return {status:"ready" as const,revision:result.source.savedRevision,receipt:courtPlanReceipt(event,division,eventRevision,result.source,result.reviewed),matchCount:result.activeBookings.length};
}
export async function activateRotationCourts(account:string,event:string,division:string,eventRevision:number,courtIds:readonly string[],expectedRevision:number,receipt:string){
 const result=await buildReview(account,event,division,eventRevision,courtIds);
 if(result.status!=="prepared")return failure(result.reason,result.status==="conflict"?"conflict":"invalid");
 if(result.view.confirmation.status!=="saved"||result.source.savedRevision!==expectedRevision||courtPlanReceipt(event,division,eventRevision,result.source,result.reviewed)!==receipt)
   return failure("The saved court plan changed. Review the current allocation again.","conflict");
 const revision=await activateReviewedCourtPlan(account,event,division,eventRevision,result.source,result.reviewed,result.activeBookings);
 return revision?{status:"active" as const,revision}:failure("The shared court schedule changed before activation.","conflict");
}
