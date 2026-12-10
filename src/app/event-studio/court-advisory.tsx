"use client";

import {useEffect,useState} from "react";
import type {recommendOpenCourt} from "@/lib/scheduling/court-recommendations";
import WorkspacePanel from "./workspace-panel";

type Advice=ReturnType<typeof recommendOpenCourt>;
const title={keep:"Keep court open","same-time":"Move courts, same time",early:"Offer an earlier start"} as const;
const timing=(court?:string,time?:string)=>time?[court,time].filter(Boolean).join(" · "):"Time not forecast";

export function CourtAdvisoryComparison({data}:{data:Advice}){
  const [selected,setSelected]=useState<Advice["recommendation"]>(data.recommendation);
  const options=[["keep",data.keep],["same-time",data.sameTime],["early",data.early]] as const;
  const active=options.find(([key])=>key===selected)?.[1]??data.keep;
  const impact=active.impact.filter(r=>r.before!==r.after||r.beforeCourt!==r.afterCourt);
  const delta=active.lateBefore-active.lateAfter;
  return <section className="es-advice" aria-label="Court recommendation comparison">
    <p><strong>{data.court} · From {data.from}</strong> · Next {data.window} min</p>
    <p>Read-only. No bookings move and no players are contacted. Forecasts use booked match lengths and recorded starts and finishes.</p>
    <div className="es-advice-options" role="group" aria-label="Compare options">
      {options.map(([key,option])=><button type="button" key={key} className="es-secondary" disabled={!option} aria-pressed={selected===key} onClick={()=>setSelected(key)}>
        <strong>{title[key]}</strong><small>{!option?"No suitable match":key===data.recommendation?"Recommended":"Compare impact"}</small>
      </button>)}
    </div>
    {active.move?<p><strong>{active.move.title}</strong> · {active.move.court} at {active.move.start}
      {active.kind==="early"?<> instead of {active.move.published}. Both entries are checked in. That is not consent to start early. Each player would still need to agree, and the original booking stays protected.</>:<>. The scheduled start time stays the same.</>}
    </p>:<p>{data.recommendation==="keep"?"Keep this court as a buffer. No checked move offers a reliable reduction in delay.":"This is the baseline. Keeping the court open does not change any bookings."}</p>}
    <p><strong>{delta} min less estimated delay</strong> across {active.improved} {active.improved===1?"match":"matches"}. {active.unknown?active.unknown+" match times could not be forecast. ":""}{data.blockedBy.checkIn?"Some nearby matches were excluded because their entries are not checked in.":""}</p>
    <p className="es-note">Delay is summed across the affected starts. It is not minutes saved off the end of the tournament or a measure of when players arrived.</p>
    {data.blockedBy.unknown>0&&<p className="es-note">Some nearby options could not be checked because booking, lineup or timing information was incomplete.</p>}
    {impact.length>0&&<><h3>What changes in this forecast</h3><ImpactRows rows={impact}/></>}
    <details><summary>See every match on this day ({active.impact.length})</summary>
      <ImpactRows rows={active.impact}/>
    </details>
  </section>;
}

function ImpactRows({rows}:{rows:Advice["keep"]["impact"]}){
  return <ul className="es-run-matches es-advice-impact">{rows.map(row=><li key={row.id}>
    <div><strong>{row.title}</strong><p>{row.division}{row.published?" · Booked "+row.published:" · Unassigned"}</p>
      {row.state==="upcoming"?<p>Keep open · {timing(row.beforeCourt,row.before)}<br/>This option · {timing(row.afterCourt,row.after)}</p>:<p>{row.state==="playing"?"In play":"Finished"} · unchanged</p>}
    </div>
  </li>)}</ul>;
}

export default function CourtAdvisory({event,day,courts,close}:{event:string;day:string;courts:{id:string;name:string}[];close:()=>void}){
  const [court,setCourt]=useState(courts[0]?.id??"");
  const [refresh,setRefresh]=useState(0);
  const [response,setResponse]=useState<{key:string;data?:Advice;error?:string}>();
  const key=JSON.stringify([court,refresh,day]);
  useEffect(()=>{
    if(!court)return;
    const abort=new AbortController();
    fetch("/api/event-studio/run?"+new URLSearchParams({event,view:"court-recommendations",date:day,court}),
      {method:"GET",cache:"no-store",signal:abort.signal}).then(async res=>{
        const payload=await res.json();
        if(!abort.signal.aborted)setResponse(res.ok?{key,data:payload}:{key,error:payload.error??"Could not check the court."});
      }).catch(()=>{if(!abort.signal.aborted)setResponse({key,error:"Could not check the court. Try refreshing."});});
    return ()=>abort.abort();
  },[event,day,court,key]);
  const view=response?.key===key?response:undefined;
  return <WorkspacePanel title="Fill an open court" onClose={close}>
    <div className="rh-actions"><label>Court <select value={court} onChange={e=>setCourt(e.target.value)}>
      {courts.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <button type="button" className="es-secondary" onClick={()=>setRefresh(n=>n+1)}>Refresh forecast</button>
    </div>
    {view?.data?<CourtAdvisoryComparison key={key} data={view.data}/>:view?.error?<p role="alert">{view.error}</p>:<p role="status">Checking the schedule…</p>}
  </WorkspacePanel>;
}
