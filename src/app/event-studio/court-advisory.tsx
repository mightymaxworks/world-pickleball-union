"use client";

import {useEffect,useState} from "react";
import type {recommendOpenCourt} from "@/lib/scheduling/court-recommendations";

type Advice=ReturnType<typeof recommendOpenCourt>;
type Option=Advice["keep"];
type Kind=Advice["recommendation"];
const title={keep:"Keep court open","same-time":"Move courts, same time",early:"Offer an earlier start"} as const;
const timing=(court?:string,time?:string)=>time?[court,time].filter(Boolean).join(" · "):"Time not forecast";
const optionsFor=(data:Advice)=>[["keep",data.keep],["same-time",data.sameTime],["early",data.early]] as const;

function forecastLine(option:Option){
  const delta=option.lateBefore-option.lateAfter;
  return delta>0?"About "+delta+" min less combined delay across "+option.improved+" "+(option.improved===1?"match":"matches")+".":"No projected reduction in delay.";
}

export function CourtRecommendation({data}:{data:Advice}){
  const [alternative,setAlternative]=useState<Kind>();
  const options=optionsFor(data);
  const active=options.find(([kind])=>kind===data.recommendation)?.[1]??data.keep;
  const comparison=options.find(([kind])=>kind===alternative)?.[1];
  const move=active.move;
  const keepReason=data.blockedBy.checkIn?"Some nearby matches are still waiting for check-in.":
    data.blockedBy.unknown||data.keep.unknown?"Some nearby match times or lineups couldn’t be verified.":
      "No checked move would reduce the projected delay.";
  return <aside className="es-court-recommendation" aria-label="Court recommendation">
    <p className="es-kicker">Court recommendation · Read-only</p>
    <h3>{move?active.kind==="early"?"Possible early start for "+move.title:"Move "+move.title+" to "+move.court:"Keep court open"}</h3>
    {move?<><p><strong>{active.kind==="early"?move.court+" · "+move.start+" instead of "+move.published:"Same start time · "+move.start}</strong></p>
      {active.kind==="early"&&<p>Players must agree. Check-in is not consent.</p>}
      <p>{forecastLine(active)}</p></>:<p>{keepReason}</p>}
    <details className="es-advice-details"><summary>See impact</summary>
      <Impact option={active}/>
      <details className="es-advice-details"><summary>Compare alternatives</summary>
        <div className="es-advice-options" role="group" aria-label="Alternative options">
          {options.filter(([kind])=>kind!==data.recommendation).map(([kind,option])=><button key={kind} type="button" className="es-secondary"
            disabled={!option} aria-pressed={alternative===kind} onClick={()=>setAlternative(kind)}>
            <strong>{title[kind]}</strong><small>{option?"Compare impact":"No suitable match"}</small>
          </button>)}
        </div>
        {comparison&&<section className="es-advice" aria-label={title[comparison.kind]}>
          {comparison.move&&<p><strong>{comparison.move.title}</strong> · {comparison.move.court} at {comparison.move.start}
            {comparison.kind==="early"?" instead of "+comparison.move.published+". Players must agree.":". Same start time."}</p>}
          <p>{forecastLine(comparison)}</p>
          <Impact option={comparison}/>
        </section>}
      </details>
      <p className="es-note">Forecast from {data.from}. Estimated delay is added across affected matches. Nothing is moved or sent to players.</p>
    </details>
  </aside>;
}

function Impact({option}:{option:Option}){
  const affected=option.impact.filter(r=>r.before!==r.after||r.beforeCourt!==r.afterCourt);
  return <section className="es-advice" aria-label="Schedule impact">
    {affected.length>0?<><h4>Affected matches</h4><ImpactRows rows={affected}/></>:<p>No match changes in this forecast.</p>}
    {option.unknown>0&&<p>{option.unknown} match {option.unknown===1?"time couldn’t":"times couldn’t"} be forecast.</p>}
    <details><summary>See every match on this day ({option.impact.length})</summary>
      <ImpactRows rows={option.impact}/>
    </details>
  </section>;
}

function ImpactRows({rows}:{rows:Option["impact"]}){
  return <ul className="es-run-matches es-advice-impact">{rows.map(row=><li key={row.id}>
    <div><strong>{row.title}</strong><p>{row.division}{row.published?" · Booked "+row.published:" · Unassigned"}</p>
      {row.state==="upcoming"?<p>Keep open · {timing(row.beforeCourt,row.before)}<br/>This option · {timing(row.afterCourt,row.after)}</p>:<p>{row.state==="playing"?"In play":"Finished"} · unchanged</p>}
    </div>
  </li>)}</ul>;
}

export default function CourtAdvisory({event,day,reload}:{event:string;day:string;reload:number}){
  const [refresh,setRefresh]=useState(0);
  const [response,setResponse]=useState<{key:string;data?:Advice;unavailable?:boolean;error?:boolean}>();
  const key=JSON.stringify([event,day,reload,refresh]);
  useEffect(()=>{
    const abort=new AbortController();
    fetch("/api/event-studio/run?"+new URLSearchParams({event,view:"court-recommendations",date:day}),
      {method:"GET",cache:"no-store",signal:abort.signal}).then(async res=>{
        if(res.ok){
          const payload=await res.json();
          if(!abort.signal.aborted)setResponse({key,data:payload});
        }else if(!abort.signal.aborted)setResponse({key,unavailable:res.status===422,error:res.status!==422});
      }).catch(()=>{if(!abort.signal.aborted)setResponse({key,error:true});});
    return ()=>abort.abort();
  },[event,day,key]);
  const view=response?.key===key?response:undefined;
  if(view?.unavailable)return null;
  if(view?.error)return <p role="status">Court recommendation unavailable. <button type="button" className="es-secondary" onClick={()=>setRefresh(n=>n+1)}>Retry forecast</button></p>;
  if(!view?.data)return <p role="status" className="es-note">Checking for a court recommendation…</p>;
  return <CourtRecommendation key={key} data={view.data}/>;
}
