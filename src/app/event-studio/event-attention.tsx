"use client";

import {useEffect,useState} from "react";
import type {AttentionItem,AttentionReason,AttentionView} from "@/lib/events/attention-v6";

type Snapshot=AttentionView&{conflictCoverage:"not-checked"|"booked-courts-only";teamCoverage:"not-checked"};
const labels:Record<AttentionReason,string>={
  "official-report":"Review reported score","official-flag":"Review official flag","finished-without-result":"Enter finished match score",
  "court-conflict":"Review overlapping court bookings","plan-booking":"Assign court","draw-review":"Review draw",
  "result-correction":"Review result correction","publication-review":"Review results for publication",
};

export default function EventAttention({event,refresh,busy,canOpen,onOpen}:{event:string;refresh:string;busy:boolean;canOpen:(item:AttentionItem)=>boolean;onOpen:(item:AttentionItem)=>void}){
  const [snapshot,setSnapshot]=useState<Snapshot>();
  const [loading,setLoading]=useState(true);
  const [problem,setProblem]=useState("");
  const [retry,setRetry]=useState(0);
  const [expanded,setExpanded]=useState(false);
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
      <button type="button" className="es-secondary" disabled={busy||loading||!canOpen(item)} onClick={()=>onOpen(item)}>{labels[item.reason]}</button></li>;
  }
  return <section className="es-attention es-connected-surface" aria-label="Event attention">
    <header><h2>Event attention</h2><button className="es-secondary" type="button" disabled={loading} onClick={()=>{setLoading(true);setRetry(n=>n+1);}}>Refresh</button></header>
    {loading&&!snapshot?<p role="status">Checking event tasks…</p>:problem?<p role="alert">{problem}</p>:snapshot&&<>
      {action.length>0?<><h3>Needs attention · {action.length}</h3><ul>{visible(action).map(task)}</ul></>:<p>No covered actions detected.</p>}
      {planning.length>0&&<><h3>Planning · {planning.length}</h3><ul>{visible(planning).map(task)}</ul></>}
      {(action.length>3||planning.length>3)&&<button type="button" className="es-secondary" onClick={()=>setExpanded(x=>!x)}>{expanded?"Show fewer tasks":"Show all tasks"}</button>}
      {snapshot.unknownDivisionIds.length>0&&<p role="status">{snapshot.unknownDivisionIds.length} {snapshot.unknownDivisionIds.length===1?"division is":"divisions are"} not fully checked. Team events and incomplete snapshots may need separate review.</p>}
      <p className="es-attention-note">{snapshot.conflictCoverage==="booked-courts-only"?"Checked identified overlapping court bookings. Players, rest, officials and teams still need separate Court board review.":"Court conflict checks are separate in Court board."}</p>
    </>}
  </section>;
}
