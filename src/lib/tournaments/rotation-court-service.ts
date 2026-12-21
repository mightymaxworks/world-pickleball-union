import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {liveBookingsForTeams,teamBookingsForLive,liveCourtRevisionGuard,teamCourtRevisionGuard} from "../scheduling/shared-court-service.ts";
import {loadRotationSchedulingState} from "./rotation-draft-service.ts";
import {recommendRotationCourtBookings} from "./rotation-court-preview.ts";

const failure=(reason:string,status:"invalid"|"conflict"="invalid")=>({status,reason,applyEligible:false as const});
async function guards(account:string,event:string,revision:number){
 const [row]=await queryD1(`SELECT p.revision AS schedule_revision,${liveCourtRevisionGuard("e.id")} AS live_guard,
 ${teamCourtRevisionGuard("e.id")} AS team_revision,json_extract(e.draft_json,'$.timezone') AS timezone
 FROM wpu_studio_events e LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id
 WHERE e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")}`,[event,revision,account]);
 return row;
}
/** Read-only suggestion. The only caller-provided placement inputs are court
 * IDs selected from the saved venue; peer bookings and identities are loaded
 * server-side. Double-read guards reject changes during preview. No booking
 * or publication endpoint is enabled by this service. */
export async function reviewRotationCourts(account:string,event:string,division:string,eventRevision:number,requested:readonly string[]){
 const initial=await loadRotationSchedulingState(account,event,division,eventRevision);
 if(!initial)return failure("Save the current private rotation plan before suggesting court times.");
 const before=await guards(account,event,eventRevision);
 if(!before||!before.schedule_revision)return failure("Save venue courts and match/rest timing in Courts first.");
 const [live,team]=await Promise.all([liveBookingsForTeams(account,event),teamBookingsForLive(event)]);
 const workspace=live.workspace;
 if(!workspace||workspace.eventRevision!==eventRevision||workspace.revision!==before.schedule_revision||
   live.guard!==before.live_guard||team.revision!==before.team_revision)return failure("The shared court schedule changed. Refresh and try again.","conflict");
 const peers=[...live.bookings,...team.bookings];
 if(peers.some(p=>!p.players.length||p.official&&!p.official.person))return failure("An existing match or official has unresolved participants. Review the shared court board first.");
 const plan=workspace.book.plans[0],courtIds=requested.length?[...requested]:plan.courts.slice(0,initial.run.courts).map(c=>c.id);
 const courts=plan.courts.map(c=>({id:c.id,name:c.name}));
 const result=recommendRotationCourtBookings({division,run:initial.run,plan,courtIds,roster:initial.roster.players,peers,timezone:String(before.timezone??"")});
 const [after,current,liveAfter,teamAfter]=await Promise.all([guards(account,event,eventRevision),
   loadRotationSchedulingState(account,event,division,eventRevision),liveBookingsForTeams(account,event),teamBookingsForLive(event)]);
 if(!after||!current||JSON.stringify(before)!==JSON.stringify(after)||
   initial.roster.digest!==current.roster.digest||JSON.stringify(initial.run)!==JSON.stringify(current.run)||
   JSON.stringify(live.bookings)!==JSON.stringify(liveAfter.bookings)||JSON.stringify(team.bookings)!==JSON.stringify(teamAfter.bookings)||
   liveAfter.guard!==before.live_guard||teamAfter.revision!==before.team_revision||JSON.stringify(workspace)!==JSON.stringify(liveAfter.workspace))
   return failure("The saved players or court schedule changed. Refresh and try again.","conflict");
 const meta={courts,courtIds,required:initial.run.courts,scheduleRevision:workspace.revision,runRevision:initial.run.revision};
 if(result.status!=="ready")return {...result,...meta};
 // Do not return player keys, official identity, peer bookings, or private data.
 return {...meta,status:"ready" as const,applyEligible:false as const,bookings:result.bookings.map(b=>({fixture:b.id,date:b.date,court:b.court,courtId:b.courtId,start:b.start,minutes:b.minutes}))};
}
