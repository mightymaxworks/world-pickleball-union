"use client";

import {useEffect,useState} from "react";
import type {recommendOpenCourt} from "@/lib/scheduling/court-recommendations";

type Advice=ReturnType<typeof recommendOpenCourt>;
type Option=Advice["keep"];
type Kind=Advice["recommendation"];
const title={keep:"Leave the court free","same-time":"Change courts, keep the start time",early:"Ask to start earlier"} as const;
function clock(time?:string){
  if(!time)return "Start time unknown";
  const hour=Number(time.slice(0,2));
  return (hour%12||12)+time.slice(2)+" "+(hour%24<12?"AM":"PM");
}
const timing=(court?:string,time?:string)=>time?clock(time)+(court?" on "+court:""):"Start time unknown";
const optionsFor=(data:Advice)=>[["keep",data.keep],["same-time",data.sameTime],["early",data.early]] as const;

function benefit(option:Option){
  const count=option.improved;
  return count===0?"No matches are expected to start sooner.":count===1?"1 match could start sooner.":count+" matches could start sooner.";
}

export function CourtRecommendation({data}:{data:Advice}){
  const [alternative,setAlternative]=useState<Kind>();
  const options=optionsFor(data);
  const active=options.find(([kind])=>kind===data.recommendation)?.[1]??data.keep;
  const comparison=options.find(([kind])=>kind===alternative)?.[1];
  const move=active.move;
  const keepReason=data.blockedBy.checkIn?"Some players have not checked in yet.":
    data.blockedBy.unknown||data.keep.unknown?"We don’t know all the match times or who will play yet.":
      "Moving a match wouldn’t make it start sooner.";
  return <aside className="es-court-recommendation" aria-label="Court recommendation">
    <p className="es-court-advice-status">Suggestion only. Nothing has changed.</p>
    <h3>{move?active.kind==="early"?"Ask to start earlier":"Try "+move.court+" instead":"Leave the court free"}</h3>
    {move?<><p>{move.title}</p>
      <p className="es-court-advice-time">{active.kind==="early"?timing(move.court,move.start):clock(move.start)+" · Same start time"}</p>
      {active.kind==="early"&&<p>Currently booked for {clock(move.published)}. Every player must agree first.</p>}
      <p>{benefit(active)}</p></>:<p>{keepReason}</p>}
    <details className="es-advice-details"><summary>See who’s affected</summary>
      <Impact option={active}/>
      <details className="es-advice-details"><summary>Other options</summary>
        <div className="es-advice-options" role="group" aria-label="Alternative options">
          {options.filter(([kind])=>kind!==data.recommendation).map(([kind,option])=><button key={kind} type="button" className="es-secondary"
            disabled={!option} aria-pressed={alternative===kind} onClick={()=>setAlternative(kind)}>
            <strong>{title[kind]}</strong><small>{option?"See what would happen":"No match fits this option"}</small>
          </button>)}
        </div>
        {comparison&&<section className="es-advice" aria-label={title[comparison.kind]}>
          {comparison.move&&<p><strong>{comparison.move.title}</strong>. {timing(comparison.move.court,comparison.move.start)}
            {comparison.kind==="early"?". Currently booked for "+clock(comparison.move.published)+". Every player must agree first.":". Same start time."}</p>}
          <p>{benefit(comparison)}</p>
          <Impact option={comparison}/>
        </section>}
      </details>
      <p className="es-note">These are estimated start times, checked at {clock(data.from)}. No matches move and no messages are sent.</p>
    </details>
  </aside>;
}

function Impact({option}:{option:Option}){
  const affected=option.impact.filter(r=>r.before!==r.after||r.beforeCourt!==r.afterCourt);
  return <section className="es-advice" aria-label="Schedule impact">
    {affected.length>0?<><h4>Matches that could change</h4><ImpactRows rows={affected}/></>:<p>No match is expected to change.</p>}
    {option.unknown>0&&<p>{option.unknown} {option.unknown===1?"match does":"matches do"} not have a reliable start estimate.</p>}
    <details><summary>See all matches ({option.impact.length})</summary>
      <ImpactRows rows={option.impact}/>
    </details>
  </section>;
}

function ImpactRows({rows}:{rows:Option["impact"]}){
  return <ul className="es-run-matches es-advice-impact">{rows.map(row=><li key={row.id}>
    <div><strong>{row.title}</strong><p>{row.division}{row.published?" · Booked for "+clock(row.published):" · Unassigned"}</p>
      {row.state==="upcoming"?<dl className="es-advice-times"><div><dt>If nothing changes</dt><dd>{timing(row.beforeCourt,row.before)}</dd></div><div><dt>With this suggestion</dt><dd>{timing(row.afterCourt,row.after)}</dd></div></dl>:<p>{row.state==="playing"?"In play":"Finished"} · unchanged</p>}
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
  if(view?.error)return <p role="status">Court recommendation unavailable. <button type="button" className="es-secondary" onClick={()=>setRefresh(n=>n+1)}>Check again</button></p>;
  if(!view?.data)return <p role="status" className="es-note">Checking the schedule for a suggestion…</p>;
  return <CourtRecommendation key={key} data={view.data}/>;
}
