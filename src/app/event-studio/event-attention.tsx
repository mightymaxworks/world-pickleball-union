"use client";

import { useEffect, useState } from "react";
import type { AttentionSnapshot, AttentionTask } from "@/lib/events/attention";

const labels: Record<AttentionTask["kind"], {title:string;action:string}> = {
  courts:{title:"Matches without courts",action:"Assign courts"},
  knockout:{title:"Knockout draw pending",action:"Open draw"},
  scores:{title:"Outstanding scores",action:"Review scores"},
  correction:{title:"Result correction pending",action:"Review results"},
  publish:{title:"Results ready for review",action:"Review publication"},
};

type Result = {key:string; data?:AttentionSnapshot; error?:boolean; eventBlock?:string|null};

export default function EventAttention({event,refresh,availableDivisions,busy,onTask}:{
  event:string;refresh:string;availableDivisions:readonly {id:string;name:string}[];
  busy:boolean;onTask:(task:AttentionTask)=>void;
}){
  const [retry,setRetry]=useState(0);
  const [filter,setFilter]=useState("");
  const [result,setResult]=useState<Result>();
  const key=JSON.stringify([event,refresh,retry]);
  useEffect(()=>{
    const abort=new AbortController();
    let running=false;
    const load=async()=>{
      if(running||abort.signal.aborted)return;
      running=true;
      try{
        const response=await fetch("/api/event-studio/run?"+new URLSearchParams({event,view:"attention"}),{
          signal:abort.signal,cache:"no-store",
        });
        if(!response.ok)throw new Error("Attention unavailable");
        const data=await response.json() as {attention:AttentionSnapshot;eventBlock?:string|null};
        if(!Array.isArray(data.attention?.tasks)||!Array.isArray(data.attention?.unknownDivisionIds))throw new Error("Invalid attention response");
        if(!abort.signal.aborted)setResult({key,data:data.attention,eventBlock:data.eventBlock});
      }catch{if(!abort.signal.aborted)setResult({key,error:true});}
      finally{running=false;}
    };
    const refreshVisible=()=>{if(!document.hidden)void load();};
    void load();
    const timer=window.setInterval(refreshVisible,15000);
    document.addEventListener("visibilitychange",refreshVisible);
    window.addEventListener("focus",refreshVisible);
    return ()=>{
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",refreshVisible);
      window.removeEventListener("focus",refreshVisible);
    };
  },[event,key]);
  const current=result?.key===key?result:undefined;
  const snapshot=current?.data;
  const tasks=snapshot?.tasks??[];
  const available=new Set(availableDivisions.map(d=>d.id));
  const choices=Array.from(new Map(tasks.map(t=>[t.divisionId,t.divisionName])));
  const selected=choices.some(([id])=>id===filter)?filter:"";
  const visible=tasks.filter(t=>!selected||t.divisionId===selected);
  return <section className="es-connected-surface es-event-attention" aria-label="Needs your attention">
    <div className="es-attention-heading"><h2>Needs your attention</h2>
      <button className="es-secondary" type="button" disabled={busy||!current} onClick={()=>setRetry(n=>n+1)}>Refresh tasks</button></div>
    {!current?<p role="status">Checking tournament divisions…</p>:current.error?
      <p role="status">Couldn’t check tasks. Refresh to try again.</p>:current.eventBlock?
      <p role="status">The published programme is not available yet.</p>:<>
      <p role="status">{tasks.length?tasks.length+" outstanding task groups":snapshot?.unknownDivisionIds.length?"No detected tasks in the checked divisions.":"No outstanding tasks detected."}</p>
      {!!snapshot?.unknownDivisionIds.length&&<p>Some divisions are not ready or cannot be checked yet ({snapshot.unknownDivisionIds.length}).</p>}
      {choices.length>1&&<label>Filter tasks by division <select value={selected} onChange={e=>setFilter(e.target.value)}>
        <option value="">All divisions</option>{choices.map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>}
      {!!visible.length&&<ul className="es-attention-tasks">{visible.map(task=><li key={task.id}>
        <div><strong>{labels[task.kind].title}{task.kind==="courts"||task.kind==="scores"?" · "+task.count:""}</strong><p>{task.divisionName}</p></div>
        {available.has(task.divisionId)?<button className="es-secondary" type="button" disabled={busy} onClick={()=>onTask(task)}>{labels[task.kind].action}<span className="es-attention-sr"> · {task.divisionName}</span></button>:<small>Division not available in this workspace.</small>}
      </li>)}</ul>}
    </>}
  </section>;
}
