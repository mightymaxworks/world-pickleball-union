import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import type { PilotMatchProgress } from "@/lib/events/pilot-guide";
import { approvedHostEvent } from "@/lib/events/host-onboarding";
import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isCalendarDate } from "@/lib/events/competition";
import { isEventId } from "@/lib/events/model";
import { readLaunchReadiness, saveLaunchReadiness } from "@/lib/events/launch-service";
import { getEvent } from "@/lib/events/service";
import { externalRosterEnabled, singlesRunEnabled, standaloneKnockoutEnabled, type EntrantKind } from "@/lib/tournaments/entrant";
import { externalSinglesInUse } from "@/lib/entries/external-roster";
import { seedHarbourCourts,takeHarbourTestRole } from "@/lib/tournaments/harbour-court-fixtures";
import { publishedPortraits } from "@/lib/passport/public-portrait-service";
import { privateRankingPreview } from "@/lib/tournaments/ranking-preview-service";
import { eventCloseoutReady, readEventCloseout, signEventCloseout } from "@/lib/tournaments/event-closeout-service";
import { liveBookingsForTeams, sharedCourtsEnabled, teamBookingsForLive } from "@/lib/scheduling/shared-court-service";
import { attentionBookingKey, attentionConflicts } from "@/lib/scheduling/attention-conflicts";
import { attentionFromSnapshots } from "@/lib/events/attention-v6-snapshot";
import { verifiedMatchesCsv } from "@/lib/tournaments/closeout";
import { suggestCourtPlan, updateLiveCourtEstimate, reviewLiveCourtRecommendation, applyEventCourtPlan, divisionCloseout, changeEventCourtDelay, changeRun, eventCourtRecommendations, eventScheduleBoard, placeEventMatch, eventCourtBoard, eventRunChoices, liveCourtRehearsal, runChoices, runWorkspace, tournamentRunReady, publicResultFor } from "@/lib/tournaments/service";

import { isStandaloneFormat } from "@/lib/events/competition";

export const dynamic="force-dynamic";
const unavailable=()=>controlError(503,"Run tournament is temporarily unavailable.");
function entrant(value:unknown,includeSingles:boolean):EntrantKind|Response {
  if(value===null||value===undefined||value==="doubles")return "doubles";
  if(value!=="singles")return controlError(400,"Choose singles or doubles.");
  return includeSingles?"singles":controlError(404,"Division not available in Run tournament.");
}
function standaloneFormat(value:unknown,event:string):boolean|Response {
  if(value===null||value===undefined)return false;
  if(!isStandaloneFormat(value))return controlError(400,"Unknown draw format.");
  return isManagedPilotEvent(event)||(value==="single-elimination"&&standaloneKnockoutEnabled())||controlError(404,"Division not available in Run tournament.");
}
async function scope(event:unknown) {
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to Event Studio.");
  if(!isEventId(event))return controlError(400,"Choose a tournament.");
  if(!await tournamentRunReady())return unavailable();
  const record=await getEvent(account,event);
  if(!record)return controlError(404,"Tournament not available in your workspace.");
  return {account,event,record};
}
export async function GET(request:Request) {
  try {
    const q=new URL(request.url).searchParams;
    const ctx=await scope(q.get("event"));
    if(ctx instanceof Response)return ctx;
    if(q.get("view")==="published-portraits"){
      const division=q.get("division"),revision=q.get("revision");
      if(!isEventId(division)||!revision||!/^\d{1,10}$/.test(revision))return controlError(400,"Choose a published result.");
      const result=await publicResultFor(ctx.record.slug,division);
      if(!result||result.revision!==Number(revision))return controlJson({revision:null,identities:{}});
      return controlJson({revision:result.revision,identities:await publishedPortraits(ctx.record.slug,division,result.revision,result.result.pairs).catch(()=>({}))});
    }
    if(q.get("view")==="launch")return controlJson({readiness:await readLaunchReadiness(ctx.account,ctx.event)});
    if(q.get("view")==="pilot-guide"){
      if(!isManagedPilotEvent(ctx.event)||ctx.record.publishedRevision===null)
        return controlError(404,"No published pilot event in this workspace.");
      if(!await eventCloseoutReady())return unavailable();
      const closeout=await readEventCloseout(ctx.account,ctx.event);
      const selected=q.get("division");
      if(selected!==null&&!isEventId(selected))return controlError(400,"Choose a division.");
      const division=selected===null?closeout?.divisions[0]:closeout?.divisions.find(d=>d.id===selected);
      if(!closeout||!division)return controlError(404,"No such published pilot division is available.");
      // The guide is read-only. Use the same published-draw and closeout state that the desk uses.
      // Unsaved or unpublished edits do not reset a live event’s progress.
      const ready=division.locked&&division.total&&!division.missingCourts?
        await readLaunchReadiness(ctx.account,ctx.event):null;
      const progress:PilotMatchProgress={
        locked:Boolean(division.locked),total:division.total,missingCourts:division.missingCourts,missingScores:division.missingScores,
        rehearsal:!ready?"unavailable":Object.values(ready.checks).every(Boolean)?"complete":"pending",
        live:Boolean(ready?.active||ready?.confirmed||division.total>division.missingScores),
        published:division.verifiedRevision!==null,correction:division.block==="correction",signed:closeout.status==="closed",
        anotherDivisionBlocked:closeout.divisions.some(d=>d.id!==division.id&&d.block!==null),awaitingKnockout:division.block==="draw",
      };
      return controlJson({progress});
    }
    if(q.get("view")==="event-closeout"){
      if(!await eventCloseoutReady())return controlError(503,"Event closeout is temporarily unavailable.");
      const closeout=await readEventCloseout(ctx.account,ctx.event);
      if(!closeout)return controlError(404,"Tournament not available in your workspace.");
      const receipt=q.get("receipt");
      if(receipt===null)return controlJson({closeout});
      if(!/^[1-9][0-9]{0,9}$/.test(receipt))return controlError(400,"Choose a signed receipt edition.");
      if(closeout.status!=="closed"||!closeout.receipt||closeout.receipt.edition!==Number(receipt))
        return controlError(409,"This receipt is no longer current. Refresh Event closeout and review the latest results.");
      return new Response(JSON.stringify({event:ctx.event,...closeout.receipt},null,2),{headers:{
        "Content-Type":"application/json; charset=utf-8",
        "Content-Disposition":'attachment; filename="wpu-event-closeout-'+receipt+'.json"',
        "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
      }});
    }
    const includeSingles=singlesRunEnabled(ctx.event)||await approvedHostEvent(ctx.event)||await externalSinglesInUse(ctx.event);
    if(q.get("view")==="attention"){
      if(ctx.record.publishedRevision===null)return controlError(409,"Publish the event programme before reviewing live attention.");
      if(!await eventCloseoutReady())return controlError(503,"Event attention is temporarily unavailable.");
      const [closeout,schedule]=await Promise.all([
        readEventCloseout(ctx.account,ctx.event),eventScheduleBoard(ctx.account,ctx.event,includeSingles,true),
      ]);

      const live=await liveBookingsForTeams(ctx.account,ctx.event).catch(()=>undefined);
      const useTeams=sharedCourtsEnabled(ctx.event)&&closeout?.divisions.some(d=>d.kind==="team");
      const team=useTeams?await teamBookingsForLive(ctx.event).catch(()=>undefined):undefined;
      const current=await getEvent(ctx.account,ctx.event);
      if(!current||!closeout)return controlError(404,"Tournament not available in your workspace.");
      if(current.publishedRevision!==ctx.record.publishedRevision||closeout.eventBlock)
        return controlError(409,"The published programme changed. Refresh event attention.");

      const revisions=new Map(live?.rows.map(r=>[r.division_id,Number(r.revision)]));
      const individual=schedule.matches.filter(m=>!m.team);
      const teamRows=schedule.matches.filter(m=>m.team);
      const sameSnapshot=live&&individual.every(m=>revisions.get(m.division)===m.revision)&&
        live.rows.every(r=>schedule.matches.some(m=>m.division===r.division_id&&m.revision===Number(r.revision)));
      const zones=new Set([...(live?.rows.map(r=>String(r.time_zone))??[]),...teamRows.map(m=>m.timezone)]);
      const readyBookings=new Set(schedule.matches.filter(m=>m.ready&&!m.reservation).map(m=>attentionBookingKey(m.division,m.match)));
      const risks=sameSnapshot&&live&&zones.size===1?attentionConflicts([
        ...live.bookings.filter(b=>readyBookings.has(attentionBookingKey(b.division,b.id))),...(team?.bookings??[]),
      ],[...zones][0]):undefined;
      const attention=attentionFromSnapshots(closeout.divisions,individual,
        {basis:schedule.basis,courts:schedule.courts,days:schedule.days,conflicts:risks?.found});

      const byBooking=new Map(individual.map(m=>[attentionBookingKey(m.division,m.match),m]));
      const items=attention.items.map(item=>{
        const booking=item.matchId?byBooking.get(attentionBookingKey(item.divisionId,item.matchId)):undefined;
        return booking?.movable&&booking.time&&["court-conflict","player-conflict","rest-conflict","referee-conflict"].includes(item.reason)&&
          (isManagedPilotEvent(ctx.event)||externalRosterEnabled(ctx.event))
          ?{...item,recommendation:{id:booking.id,day:booking.day,title:booking.title,time:booking.time}}:item;
      });
      for(const row of teamRows){
        if(!row.team||!team||team.revision!==row.revision||row.state==="Finished")continue;
        const reason=risks?.found.get(attentionBookingKey("teams",row.team.fixture+"/"+row.team.match));
        if(reason)items.push({id:JSON.stringify([row.division,row.team.fixture,row.team.match,reason]),
          divisionId:row.division,divisionName:row.divisionName,matchCode:row.matchCode,reason,lane:"action",priority:25,
          team:{fixture:row.team.fixture,line:row.team.match,...(row.team.canDelay?{proposal:{revision:row.revision,title:row.title}}:{})}});
      }
      items.sort((a,b)=>a.priority-b.priority||a.divisionId.localeCompare(b.divisionId)||a.id.localeCompare(b.id));
      return controlJson({attention:{...attention,items,status:items.some(item=>item.lane==="action")?"action-needed":attention.status,
        bookingRisksChecked:!!risks&&!risks.limited&&(!useTeams||!!team)}});


    }
    if(q.get("view")==="desk")return controlJson({divisions:await eventRunChoices(ctx.account,ctx.event,includeSingles)});
    if(q.get("view")==="court-recommendations"){
      const date=q.get("date"),court=q.get("court");
      if(!date||!isCalendarDate(date)||court!==null&&!/^[a-zA-Z0-9_-]{1,48}$/.test(court))
        return controlError(400,"Choose an event day and court.");
      const result=await eventCourtRecommendations(ctx.account,ctx.event,includeSingles,date,court);
      return result?controlJson(result):controlError(422,"No advisory view for this court and day. Check your saved venue hours and booked divisions.");
    }
    if(q.get("view")==="schedule")return controlJson(await eventScheduleBoard(ctx.account,ctx.event,includeSingles,true));
    if(q.get("view")==="courts")return controlJson({slots:await eventCourtBoard(ctx.account,ctx.event,includeSingles)});
    const entrantKind=entrant(q.get("entrantKind"),includeSingles);
    if(entrantKind instanceof Response)return entrantKind;
    const standalone=standaloneFormat(q.get("format"),ctx.event);
    if(standalone instanceof Response)return standalone;
    const division=q.get("division");
    if(division===null)return controlJson({divisions:await runChoices(ctx.account,ctx.event,entrantKind,standalone)});
    if(!isEventId(division))return controlError(400,"Choose a division.");
    if(q.get("view")==="ranking-preview"){
      const preview=await privateRankingPreview(ctx.account,ctx.event,division);
      return preview?controlJson({preview}):controlError(404,"This preview is for non-age-restricted Mixed Doubles with Pools + Knockout.");
    }
    if(q.get("view")==="export"){
      const file=q.get("file");
      if(file!=="csv"&&file!=="json")return controlError(400,"Choose CSV or JSON.");
      const data=await divisionCloseout(ctx.account,ctx.event,division,entrantKind,standalone);
      if(!data)return controlError(404,"Publish verified results before downloading this division’s closeout.");
      const stem=data.eventSlug.replace(/[^a-z0-9-]/g,"").slice(0,80)||"tournament";
      const label=file==="csv"?"verified-matches":"organiser-audit";
      return new Response(file==="csv"?verifiedMatchesCsv(data):JSON.stringify(data,null,2),{headers:{
        "Content-Type":file==="csv"?"text/csv; charset=utf-8":"application/json; charset=utf-8",
        "Content-Disposition":'attachment; filename="'+stem+"-"+division+"-"+label+"."+file+'"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff",
      }});
    }
    if(q.get("view")==="rehearsal"){
      const snapshot=await liveCourtRehearsal(ctx.account,ctx.event,division,entrantKind,standalone);
      return snapshot?controlJson({snapshot}):controlError(422,"This private rehearsal needs a locked division with matches on one event day. Use the shared schedule for multi-day bookings.");
    }
    const run=await runWorkspace(ctx.account,ctx.event,division,entrantKind,standalone);
    return run?controlJson({run}):controlError(404,"Division not available in Run tournament.");
  }catch{return unavailable();}
}
export async function POST(request:Request) {
  if(!isSameOrigin(request))return controlError(403,"This request did not come from Event Studio.");
  try {
    const body=await controlBody(request,20000);
    if(!body)return controlError(400,"Choose a division.");
    const ctx=await scope(body.event);
    if(ctx instanceof Response)return ctx;
    if(body.action==="seed-harbour-courts"){
      const result=await seedHarbourCourts(ctx.account,ctx.event,body.confirmed);
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    if(body.action==="take-harbour-test-role"){
      const result=await takeHarbourTestRole(ctx.account,ctx.event,body.confirmed);
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    if(body.action==="save-rehearsal"||body.action==="confirm-launch"){
      const saved=await saveLaunchReadiness(ctx.account,ctx.event,body);
      return "status" in saved?controlError(saved.status??503,saved.error??"Launch readiness is temporarily unavailable."):controlJson(saved);
    }
    if(body.action==="start-match"||body.action==="score"&&body.completedResult!==true){
      const launch=await readLaunchReadiness(ctx.account,ctx.event);
      if(launch&&!launch.active&&(!launch.confirmed||launch.blockers.length))
        return controlError(409,"Complete the rehearsal checklist in Event Studio, then confirm Go Live before starting or scoring a real match.");
    }
    if(body.action==="sign-event-closeout"){
      if(!await eventCloseoutReady())return controlError(503,"Event closeout is temporarily unavailable.");
      const result=await signEventCloseout(ctx.account,ctx.event,body);
      return "status" in result?controlError(result.status,result.error):controlJson({closeout:result.closeout});
    }
    const includeSingles=singlesRunEnabled(ctx.event)||await approvedHostEvent(ctx.event)||await externalSinglesInUse(ctx.event);
    if(body.action==="event-court-suggestion"){
      const result=await reviewLiveCourtRecommendation(ctx.account,ctx.event,body,includeSingles);
      return result.ok?("preview" in result?controlJson({preview:result.preview}):controlJson({applied:result.applied})):controlError(result.status,result.error);
    }
    if(body.action==="event-court-estimate"){
      const result=await updateLiveCourtEstimate(ctx.account,ctx.event,body,includeSingles);
      return result.ok?controlJson({saved:true}):controlError(result.status,result.error);
    }
    if(body.action==="suggest-court-plan"){
      if(!isManagedPilotEvent(ctx.event)&&!externalRosterEnabled(ctx.event))return controlError(404,"Scheduling suggestions are unavailable for this event.");
      if(typeof body.date!=="string"||!isCalendarDate(body.date)||body.match!==undefined&&
        (typeof body.match!=="string"||!/^[-\w]{1,48}:[-\w]{1,80}$/.test(body.match)))
        return controlError(400,"Choose an event day and an available match.");
      const court=body.destinationCourt;
      if(court!==undefined&&(body.match===undefined||typeof court!=="string"||!/^[-\w]{1,48}$/.test(court)))
        return controlError(400,"Choose a court for this match.");
      if(body.laterOnly===true&&typeof body.match!=="string")return controlError(400,"Choose a booked match to move later.");
      const result=await suggestCourtPlan(ctx.account,ctx.event,includeSingles,body.date,body.match as string|undefined,
        body.wholeEvent===true&&body.match===undefined,court as string|undefined,body.laterOnly===true);
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    if(body.action==="event-court-plan"){
      const result=await applyEventCourtPlan(ctx.account,ctx.event,body,includeSingles);
      return result.ok?("preview" in result?controlJson({preview:result.preview}):controlJson({applied:result.applied})):controlError(result.status,result.error);
    }
    if(body.action==="event-court-place"){
      const result=await placeEventMatch(ctx.account,ctx.event,body,includeSingles);
      return result.ok?("preview" in result?controlJson({preview:result.preview,receipt:"receipt" in result?result.receipt:undefined}):controlJson({saved:true})):controlError(result.status,result.error);
    }
    if(body.action==="event-court-delay"){
      const result=await changeEventCourtDelay(ctx.account,ctx.event,body,includeSingles);
      return result.ok?("preview" in result?controlJson({preview:result.preview}):controlJson({applied:result.applied})):("alternatives" in result?controlJson({error:result.error,alternatives:result.alternatives},result.status):controlError(result.status,result.error));
    }
    if(!isEventId(body.division))return controlError(400,"Choose a division.");
    const entrantKind=entrant(body.entrantKind,includeSingles);
    if(entrantKind instanceof Response)return entrantKind;
    const standalone=standaloneFormat(body.format,ctx.event);
    if(standalone instanceof Response)return standalone;
    const result=await changeRun(ctx.account,ctx.event,body.division,body,entrantKind,standalone);
    return result.ok?("preview" in result?controlJson({preview:result.preview,receipt:"receipt" in result?result.receipt:undefined}):controlJson({run:result.run})):controlError(result.status,result.error);
  }catch{return unavailable();}
}
