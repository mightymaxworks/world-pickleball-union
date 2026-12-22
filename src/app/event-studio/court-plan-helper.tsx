"use client";
import {useCourtLocale} from "./court-locale";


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
  const {t,locale,message}=useCourtLocale(),zh=locale==="zh-Hans";
  const dayLabel=(date:string)=>zh?date:displayDate(date);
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
  const title=t(booking?.time?"Move match":booking?"Find a court":compactReview?"Review suggested schedule":"Suggested schedule");
  return <WorkspacePanel title={title} onClose={close} busy={saving} className={"es-scheduling-panel"+(compactReview?" manshi-board-modal":"")}>
    <div className="es-fields">
      {booking&&<div><p><strong>{booking.title}</strong></p><p>{booking.divisionName}</p>
        {booking.entries.some(entry=>entry.divisions.length>1)&&<details><summary>{t("Entries across divisions")}</summary>
          <ul>{booking.entries.map((entry,i)=><li key={i}>{entry.name} · {entry.divisions.join(", ")}</li>)}</ul>
        </details>}
      </div>}
      {!proposal&&!error&&<p role="status">{booking?t("Finding a court…"):t("Finding a schedule…")}</p>}
      {error&&<p role="alert" className="es-error">{message(error)}</p>}
      {proposal&&<>
        {compactReview&&!booking?<section className="manshi-board-preview" aria-label={t("Recommended bookings")}>
          <div><h3>{proposal.preview.changes.length}{zh?" 项场地预约 · ":" bookings · "} {wholeEvent?t("Whole event"):dayLabel(day)}</h3>
          <p>{proposal.remaining>0?(zh?`仍有 ${proposal.remaining} 场比赛需分配场地，请审核这些比赛或调整场地开放时间。`:proposal.remaining+" matches still need a court. Review those matches or adjust the venue hours."):t("Every match included in this review fits. Existing bookings stay in place.")}</p></div>
          <ul>{proposal.preview.changes.map(change=><li key={change.id}>
            <span><strong>{change.title}</strong><small>{change.divisionName}</small></span>
            <span><strong>{change.after.time}</strong><small>{change.after.court}{wholeEvent?" · "+dayLabel(change.after.date):""}</small></span>
          </li>)}</ul>
        </section>:<section className="es-court-plan-result" aria-label={booking?t("Recommended move"):t("Recommended bookings")}>
          <h3>{booking?t("Recommended move"):proposal.preview.changes.length+(zh?" 项建议预约":" recommended bookings")}</h3>
          {!booking&&<p>{t("Places waiting matches while keeping existing bookings.")}</p>}
          {proposal.preview.changes.map(change=><div key={change.id} className="es-fields">
            {!booking&&<strong>{change.divisionName} · {change.title}</strong>}
            {change.before&&<p>{zh?"当前安排 · ":"Current · "}{change.before.court} · {dayLabel(change.before.date)} · {change.before.time}</p>}
            <p><strong>{change.after.court} · {change.after.time}</strong> · {dayLabel(change.after.date)}</p>
          </div>)}
          <p>{t("Checked against venue hours, match order, player rest, referee duties and other court bookings.")}</p>
          {proposal.remaining>0&&<p>{zh?`仍有 ${proposal.remaining} 场比赛需分配场地，应用这些预约后可继续审核。`:`${proposal.remaining} matches still need a court. You can review them after applying these bookings.`}</p>}
        </section>}
        {(!compactReview||booking)&&<p>{legacyVisibility?t("Confirming saves the bookings on the event’s schedule."):publicFixtures?t("Confirming updates the public fixtures."):t("Confirming saves the bookings in Event Studio. Publish detailed fixtures when they’re ready to share.")}</p>}
      </>}
      {!!proposal?.teamLinesPending&&<p>{zh?`团体赛程中仍有 ${proposal.teamLinesPending} 场对阵需分配场地。已检查现有团体赛预约是否冲突。`:`${proposal.teamLinesPending} team lines still need courts in Team fixtures. Existing booked team lines were checked for clashes.`}</p>}
      {!!proposal?.needsDraw?.length&&<p>{zh?`安排 ${proposal.needsDraw.join("、")} 前，请确认淘汰赛签表。`:`Confirm the knockout draw before scheduling ${proposal.needsDraw.join(", ")}.`}</p>}
      {!!proposal?.waiting?.length&&<details>
        <summary>{t("Matches that still need a court")}</summary>
        <ul>{proposal.waiting.map((item,i)=><li key={i}><strong>{item.division} · {item.title}</strong><br/>{message(item.reason)}</li>)}</ul>
      </details>}
      {!!proposal?.capacity?.length&&<details>
        <summary>{t("Players entered in multiple divisions")}</summary>
        <p>{t("Recommended entries are the entered divisions fully covered by this plan. Review the listed divisions before accepting more entries. Team lineups and future entries can change capacity.")}</p>
        <ul>{proposal.capacity.map((player,i)=><li key={i}><strong>{player.name}</strong> · {zh?`已安排 ${player.recommended}/${player.entered} 个组别`:`${player.recommended} of ${player.entered} covered`}
          {player.waiting.length>0&&<>{zh?" · 审核 ":" · Review "}{player.waiting.join(zh?"、":", ")}</>}</li>)}</ul>
      </details>}
      <div className="es-reg-actions es-court-plan-actions">
        {proposal&&<button type="button" className="es-primary" disabled={saving} onClick={()=>void confirm()}>
          {saving?t("Saving…"):booking?.time?t("Confirm move"):booking?t("Assign court"):compactReview?(zh?`保存 ${proposal.preview.changes.length} 项场地预约`:"Save "+proposal.preview.changes.length+(proposal.preview.changes.length===1?" booking":" bookings")):t("Confirm schedule")}
        </button>}
        {booking&&manual&&<button type="button" className="es-secondary" disabled={saving} onClick={manual}>{t("Other times")}</button>}
      </div>
    </div>
  </WorkspacePanel>;
}

