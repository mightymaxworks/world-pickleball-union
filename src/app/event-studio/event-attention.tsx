"use client";
import {useOperationsLocale} from "./operations-locale";

import {useEffect,useRef,useState} from "react";
import CourtPlanHelper from "./court-plan-helper";
import TeamAttentionMove from "./team-attention-move";
import type {AttentionItem,AttentionReason,AttentionView} from "@/lib/events/attention-v6";

type Snapshot=AttentionView&{conflictCoverage:"not-checked"|"booked-courts-only";teamCoverage:"not-checked";bookingRisksChecked?:boolean};
const labels:Record<AttentionReason,string>={
  "official-report":"Review reported score","official-flag":"Review official flag","finished-without-result":"Enter finished match score",
  "court-conflict":"Review overlapping court bookings","player-conflict":"Review player overlap",
  "rest-conflict":"Review player rest","referee-conflict":"Review referee conflict","plan-booking":"Assign court","draw-review":"Review draw",
  "result-correction":"Review result correction","publication-review":"Review results for publication",
};

export default function EventAttention({event,refresh,busy,canOpen,onOpen}:{event:string;refresh:string;busy:boolean;canOpen:(item:AttentionItem)=>boolean;onOpen:(item:AttentionItem)=>void}){
  const {t,locale,message}=useOperationsLocale();
  const [snapshot,setSnapshot]=useState<Snapshot>();
  const [loading,setLoading]=useState(true);
  const [problem,setProblem]=useState("");
  const [retry,setRetry]=useState(0);
  const [expanded,setExpanded]=useState(false);
  const [review,setReview]=useState<AttentionItem>();
  const [feedback,setFeedback]=useState("");
  const initiator=useRef<HTMLButtonElement|null>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const returnFocus=useRef<"task"|"heading"|undefined>(undefined);
  function closeReview(afterSave=false){
    returnFocus.current=afterSave?"heading":"task";
    setReview(undefined);
  }
  useEffect(()=>{
    if(review||!returnFocus.current)return;
    // Run only after the modal is unmounted; while it is open the board is inert.
    const frame=window.requestAnimationFrame(()=>{
      const destination=returnFocus.current;
      returnFocus.current=undefined;
      if(!destination||document.querySelector("dialog[open]"))return;
      if(destination==="task"&&initiator.current?.isConnected&&!initiator.current.disabled){
        initiator.current.focus();
        if(document.activeElement===initiator.current)return;
      }
      heading.current?.focus();
    });
    return ()=>window.cancelAnimationFrame(frame);
  },[review]);
  useEffect(()=>{
    const abort=new AbortController();
    let inFlight=false;
    const load=async()=>{
      if(inFlight||document.hidden)return;
      inFlight=true;
      try{
        const response=await fetch("/api/event-studio/run?"+new URLSearchParams({event,view:"attention"}),{signal:abort.signal,cache:"no-store"});
        if(!response.ok)throw Error();
        const data=await response.json() as {attention:Snapshot};
        if(!abort.signal.aborted){setSnapshot(data.attention);setProblem("");}
      }catch{if(!abort.signal.aborted){setSnapshot(undefined);setProblem("Couldn’t check event attention. Refresh to try again.");}}
      finally{inFlight=false;if(!abort.signal.aborted)setLoading(false);}
    };
    void load();
    const timer=window.setInterval(()=>void load(),20000);
    return ()=>{abort.abort();window.clearInterval(timer);};
  },[event,refresh,retry]);
  const action=snapshot?.items.filter(i=>i.lane==="action")??[];
  const planning=snapshot?.items.filter(i=>i.lane==="planning")??[];
  const visible=(items:AttentionItem[])=>expanded?items:items.slice(0,3);
  function task(item:AttentionItem){
    return <li key={item.id}><div><strong>{item.divisionName}</strong>{item.matchCode&&<small>{item.matchCode}</small>}</div>
      <button type="button" className="es-secondary" disabled={busy||loading||!canOpen(item)} onClick={()=>onOpen(item)}>{t(labels[item.reason])}</button>
      {(item.recommendation||item.team?.proposal)&&<button type="button" className="es-secondary" disabled={busy||loading||!canOpen(item)}
        onClick={e=>{initiator.current=e.currentTarget;setFeedback("");setReview(item);}}>{t("Preview one fix")}</button>}</li>;
  }
  return <section className="es-attention es-connected-surface" aria-label={t("Event attention")}>
    <header><h2 ref={heading} tabIndex={-1}>{t("Event attention")}</h2><button className="es-secondary" type="button" disabled={loading} onClick={()=>{setLoading(true);setRetry(n=>n+1);}}>{t("Refresh")}</button></header>
    {feedback&&<p role="status">{message(feedback)}</p>}
    {review?.recommendation&&<CourtPlanHelper event={event} day={review.recommendation.day}
      booking={{...review.recommendation,divisionName:review.divisionName,entries:[]}} laterOnly
      close={()=>closeReview()} saved={()=>{setFeedback("Move saved. Event attention is refreshing.");closeReview(true);setRetry(n=>n+1);}}/>}
    {review?.team?.proposal&&<TeamAttentionMove event={event} title={review.team.proposal.title}
      target={{division:review.divisionId,fixture:review.team.fixture,match:review.team.line,revision:review.team.proposal.revision}}
      close={()=>closeReview()} saved={()=>{setFeedback("Move saved. Event attention is refreshing.");closeReview(true);setRetry(n=>n+1);}}/>}
    {loading&&!snapshot?<p role="status">{t("Checking event tasks…")}</p>:problem?<p role="alert">{message(problem)}</p>:snapshot&&<>
      {action.length>0?<><h3>{t("Needs attention")} · {action.length}</h3><ul>{visible(action).map(task)}</ul></>:<p>{t("No covered actions detected.")}</p>}
      {planning.length>0&&<><h3>{t("Planning")} · {planning.length}</h3><ul>{visible(planning).map(task)}</ul></>}
      {(action.length>3||planning.length>3)&&<button type="button" className="es-secondary" onClick={()=>setExpanded(x=>!x)}>{t(expanded?"Show fewer tasks":"Show all tasks")}</button>}
      {snapshot.unknownDivisionIds.length>0&&<p role="status">{locale==="zh-Hans"?`还有 ${snapshot.unknownDivisionIds.length} 个组别未完全检查。团体赛和不完整的赛事状态可能需要单独审核。`:`${snapshot.unknownDivisionIds.length} ${snapshot.unknownDivisionIds.length===1?"division is":"divisions are"} not fully checked. Team events and incomplete snapshots may need separate review.`}</p>}
      <p className="es-attention-note">{t(snapshot.bookingRisksChecked?"Checked confirmed bookings for court, player, rest and referee conflicts. Unlinked players, unscheduled matches and team lines not shown still need separate review.":snapshot.conflictCoverage==="booked-courts-only"?"Checked identified overlapping court bookings. Players, rest, officials and teams still need separate Court board review.":"Court conflict checks are separate in Court board.")}</p>
    </>}
  </section>;
}
