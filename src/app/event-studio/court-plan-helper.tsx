"use client";

import {useEffect,useState} from "react";
import type {scheduleEntryCapacity} from "@/lib/tournaments/schedule-entry-capacity";
import type {EventCourtMove,EventCourtReview} from "@/lib/tournaments/event-court-plan";
import type {eventScheduleBoard} from "@/lib/tournaments/service";
import {displayDate} from "@/lib/events/model";
import WorkspacePanel from "./workspace-panel";

type Booking=Pick<Awaited<ReturnType<typeof eventScheduleBoard>>["matches"][number],"id"|"title"|"divisionName"|"time"|"entries">;
type Proposal={moves:EventCourtMove[];basis:string;preview:EventCourtReview;remaining:number;teamLinesPending?:number;needsDraw?:string[];capacity?:ReturnType<typeof scheduleEntryCapacity>;waiting?:{division:string;title:string;reason:string}[]};

export default function CourtPlanHelper({event,day,booking,close,manual,saved,publicFixtures=true,legacyVisibility=false,compactReview=false,wholeEvent=false,destinationCourt,laterOnly=false}:{
  event:string;day:string;booking?:Booking;wholeEvent?:boolean;destinationCourt?:string;laterOnly?:boolean;compactReview?:boolean;publicFixtures?:boolean;legacyVisibility?:boolean;close:()=>void;manual?:()=>void;saved:(count:number)=>void;
}){
  const [proposal,setProposal]=useState<Proposal>();
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function suggest(){
      try{
        const response=await fetch("/api/event-studio/run",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json"},
          body:JSON.stringify({event,date:day,match:booking?.id,wholeEvent,destinationCourt,laterOnly,action:"suggest-court-plan"})});
        const result=await response.json();
        if(controller.signal.aborted)return;
        if(response.ok)setProposal(result);
        else setError(result.error??"Couldn’t find a court. Try another day.");
      }catch{if(!controller.signal.aborted)setError("Couldn’t check the court schedule. Close this panel and try again.");}
    }
    void suggest();
    return ()=>controller.abort();
  },[event,day,booking?.id,wholeEvent,destinationCourt,laterOnly]);
  async function confirm(){
    if(!proposal||saving)return;
    setSaving(true);setError("");
    try{
      const response=await fetch("/api/event-studio/run",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:"event-court-plan",moves:proposal.moves,basis:proposal.basis,
          confirmed:true,receipt:proposal.preview.receipt})});
      const result=await response.json();
      if(response.ok)saved(result.applied);
      else{setProposal(undefined);setError(result.error??"Refresh the court board before trying again.");}
    }catch{setProposal(undefined);setError("Couldn’t confirm the change. Refresh the court board before trying again.");}
    finally{setSaving(false);}
  }
  const title=booking?.time?"Move match":booking?"Find a court":compactReview?"Review suggested schedule":"Suggested schedule";
  return <WorkspacePanel title={title} onClose={close} busy={saving} className={"es-scheduling-panel"+(compactReview?" manshi-board-modal":"")}>
    <div className="es-fields">
      {booking&&<div><p><strong>{booking.title}</strong></p><p>{booking.divisionName}</p>
        {booking.entries.some(entry=>entry.divisions.length>1)&&<details><summary>Entries across divisions</summary>
          <ul>{booking.entries.map((entry,i)=><li key={i}>{entry.name} · {entry.divisions.join(", ")}</li>)}</ul>
        </details>}
      </div>}
      {!proposal&&!error&&<p role="status">{booking?"Finding a court…":"Finding a schedule…"}</p>}
      {error&&<p role="alert" className="es-error">{error}</p>}
      {proposal&&<>
        {compactReview&&!booking?<section className="manshi-board-preview" aria-label="Recommended bookings">
          <div><h3>{proposal.preview.changes.length} bookings · {wholeEvent?"Whole event":displayDate(day)}</h3>
          <p>{proposal.remaining>0?proposal.remaining+" matches still need a court. Review those matches or adjust the venue hours.":"Every match included in this review fits. Existing bookings stay in place."}</p></div>
          <ul>{proposal.preview.changes.map(change=><li key={change.id}>
            <span><strong>{change.title}</strong><small>{change.divisionName}</small></span>
            <span><strong>{change.after.time}</strong><small>{change.after.court}{wholeEvent?" · "+displayDate(change.after.date):""}</small></span>
          </li>)}</ul>
        </section>:<section className="es-court-plan-result" aria-label={booking?"Recommended move":"Recommended bookings"}>
          <h3>{booking?"Recommended move":proposal.preview.changes.length+" recommended bookings"}</h3>
          {!booking&&<p>Places waiting matches while keeping existing bookings.</p>}
          {proposal.preview.changes.map(change=><div key={change.id} className="es-fields">
            {!booking&&<strong>{change.divisionName} · {change.title}</strong>}
            {change.before&&<p>Current · {change.before.court} · {displayDate(change.before.date)} · {change.before.time}</p>}
            <p><strong>{change.after.court} · {change.after.time}</strong> · {displayDate(change.after.date)}</p>
          </div>)}
          <p>Checked against venue hours, match order, player rest, referee duties and other court bookings.</p>
          {proposal.remaining>0&&<p>{proposal.remaining} matches still need a court. You can review them after applying these bookings.</p>}
        </section>}
        {(!compactReview||booking)&&<p>{legacyVisibility?"Confirming saves the bookings on the event’s schedule.":publicFixtures?"Confirming updates the public fixtures.":"Confirming saves the bookings in Event Studio. Publish detailed fixtures when they’re ready to share."}</p>}
      </>}
      {!!proposal?.teamLinesPending&&<p>{proposal.teamLinesPending} team lines still need courts in Team fixtures. Existing booked team lines were checked for clashes.</p>}
      {!!proposal?.needsDraw?.length&&<p>Confirm the knockout draw before scheduling {proposal.needsDraw.join(", ")}.</p>}
      {!!proposal?.waiting?.length&&<details>
        <summary>Matches that still need a court</summary>
        <ul>{proposal.waiting.map((item,i)=><li key={i}><strong>{item.division} · {item.title}</strong><br/>{item.reason}</li>)}</ul>
      </details>}
      {!!proposal?.capacity?.length&&<details>
        <summary>Players entered in multiple divisions</summary>
        <p>Recommended entries are the entered divisions fully covered by this plan. Review the listed divisions before accepting more entries. Team lineups and future entries can change capacity.</p>
        <ul>{proposal.capacity.map((player,i)=><li key={i}><strong>{player.name}</strong> · {player.recommended} of {player.entered} covered
          {player.waiting.length>0&&<> · Review {player.waiting.join(", ")}</>}</li>)}</ul>
      </details>}
      <div className="es-reg-actions es-court-plan-actions">
        {proposal&&<button type="button" className="es-primary" disabled={saving} onClick={()=>void confirm()}>
          {saving?"Saving…":booking?.time?"Confirm move":booking?"Assign court":compactReview?"Save "+proposal.preview.changes.length+(proposal.preview.changes.length===1?" booking":" bookings"):"Confirm schedule"}
        </button>}
        {booking&&manual&&<button type="button" className="es-secondary" disabled={saving} onClick={manual}>Other times</button>}
      </div>
    </div>
  </WorkspacePanel>;
}
