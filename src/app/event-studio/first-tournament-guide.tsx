"use client";

import { useEffect, useState } from "react";
import { pilotGuide, type PilotGuideAction, type PilotMatchProgress } from "@/lib/events/pilot-guide";
import { registrationStage } from "@/lib/entries/workspace";
import type { EventRecord } from "@/lib/events/model";
import { unavailableReason, type EntryWorkspace } from "./entries";

export default function FirstTournamentGuide({event,workspace,issues,dirty,refresh,busy,onStep}:{
  event:EventRecord;workspace?:EntryWorkspace;issues:string[];dirty:boolean;refresh:string;busy:boolean;
  onStep:(action:PilotGuideAction)=>void;
}){
  const [hidden,setHidden]=useState(false);
  const [retry,setRetry]=useState(0);
  const [loaded,setLoaded]=useState<{key:string;progress?:PilotMatchProgress;error?:boolean}>();
  const published=event.publishedRevision!==null;
  const division=event.draft.divisions[0];
  const registered=workspace?.registered.find(r=>r.divisionId===division?.id)??workspace?.registered[0];
  const setup=workspace?.setups.find(s=>s.divisionId===division?.id)?.settings;
  const stage=workspace&&division?registrationStage({
    live:registered,settings:setup,unavailable:unavailableReason(division),
    page:{date:event.draft.date,timezone:event.draft.timezone,publishedCurrent:event.revision===event.publishedRevision&&!dirty,payments:false},
  }):undefined;
  const key=event.id+":"+refresh+":"+retry;
  const needProgress=published&&stage?.stage==="closed"&&!hidden;
  useEffect(()=>{
    if(!needProgress)return;
    const abort=new AbortController();
    const url="/api/event-studio/run?"+new URLSearchParams({event:event.id,view:"pilot-guide"});
    fetch(url,{signal:abort.signal,cache:"no-store"})
      .then(async r=>{
        if(!r.ok)throw Error();
        const {progress}=await r.json() as {progress:PilotMatchProgress};
        if(!abort.signal.aborted)setLoaded({key,progress});
      }).catch(()=>{if(!abort.signal.aborted)setLoaded({key,error:true});});
    return ()=>abort.abort();
  },[needProgress,event.id,key]);
  if(hidden)return <button className="es-secondary" type="button" onClick={()=>setHidden(false)}>Show tournament guide</button>;
  const active=loaded?.key===key?loaded:undefined;
  const deadline=registered?.closesAt?new Intl.DateTimeFormat("en-GB",{
    dateStyle:"medium",timeStyle:"short",timeZone:event.draft.timezone,
  }).format(new Date(registered.closesAt*1000))+" ("+event.draft.timezone+")":undefined;
  const next=pilotGuide({published,issue:issues[0],registration:stage?.stage,registrationDetail:stage?.detail,
    confirmed:registered?.counts?.confirmed??0,deadline,progress:active?.progress});
  return <section className="es-pilot-guide" aria-label="Tournament guide">
    <p className="es-kicker">{next.step} of 8 · Tournament guide</p>
    <div aria-live="polite">
      <h2>{needProgress&&active?.error?"Couldn’t check match-day progress":next.title}</h2>
      <p>{needProgress&&active?.error?"Refresh the guide or use the Live tools as usual. Your event hasn’t changed.":next.detail}</p>
    </div>
    {next.action?<button className="es-primary" type="button" disabled={busy} onClick={()=>next.action&&onStep(next.action)}>{next.label}</button>:
      needProgress&&active?.error?<button className="es-primary" type="button" onClick={()=>setRetry(n=>n+1)}>Refresh guide</button>:
      !workspace&&published?<button className="es-secondary" type="button" disabled={busy} onClick={()=>onStep("entries")}>Open Players</button>:null}
    <details className="es-pilot-steps">
      <summary>See the full walkthrough</summary>
      <ol>
        {["Publish the event page","Set up and open entries","Invite players","Check in players, lock the draw and schedule courts",
          "Rehearse and confirm Go Live","Run matches and verify scores","Publish verified results","Sign off and download the receipt"].map((step,i)=>
            <li key={step} aria-current={i+1===next.step?"step":undefined}>{step}</li>)}
      </ol>
      <button className="es-secondary" type="button" onClick={()=>setHidden(true)}>Hide guide for this visit</button>
    </details>
  </section>;
}
