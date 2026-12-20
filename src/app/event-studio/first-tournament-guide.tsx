"use client";

import { useEffect, useState } from "react";
import { pilotGuide, type PilotGuideAction, type PilotMatchProgress } from "@/lib/events/pilot-guide";
import { registrationStage } from "@/lib/entries/workspace";
import type { EventRecord } from "@/lib/events/model";
import { unavailableReason, type EntryWorkspace } from "./entries";

export default function FirstTournamentGuide({event,workspace,issues,dirty,refresh,busy,onStep,selected,onSelect,onVenue,onCourtBoard}:{
  event:EventRecord;workspace?:EntryWorkspace;issues:string[];dirty:boolean;refresh:string;busy:boolean;
  onStep:(action:PilotGuideAction,division?:string)=>void;selected:string;onSelect:(id:string)=>void;onVenue?:()=>void;onCourtBoard?:()=>void;
}){
  const [hidden,setHidden]=useState(false);
  const [retry,setRetry]=useState(0);
  const [loaded,setLoaded]=useState<{key:string;progress?:PilotMatchProgress;error?:boolean}>();
  const published=event.publishedRevision!==null;
  const showVenue=!!onVenue;
  const [venueReady,setVenueReady]=useState<boolean>();
  useEffect(()=>{
    if(!showVenue||published)return;
    const abort=new AbortController();
    fetch("/api/event-studio/schedule?"+new URLSearchParams({event:event.id}),{signal:abort.signal,cache:"no-store"})
      .then(async response=>{
        if(!response.ok)return;
        const data=await response.json();
        if(!abort.signal.aborted)setVenueReady(Boolean(data.revision&&data.book?.plans?.[0]?.windows?.length));
      }).catch(()=>{});
    return ()=>abort.abort();
  },[event.id,published,showVenue]);
  const eligible=published&&workspace?.share?event.draft.divisions.filter(d=>workspace.share?.divisions.includes(d.id)):event.draft.divisions;
  const division=eligible.find(d=>d.id===selected)??eligible[0];
  const divisionId=division?.id;
  const registered=workspace?.registered.find(r=>r.divisionId===divisionId);
  const setup=workspace?.setups.find(s=>s.divisionId===division?.id)?.settings;
  const stage=workspace&&division?registrationStage({
    live:registered,settings:setup,unavailable:unavailableReason(division),
    page:{date:event.draft.date,timezone:event.draft.timezone,publishedCurrent:event.revision===event.publishedRevision&&!dirty,payments:false},
  }):undefined;
  const key=event.id+":"+divisionId+":"+refresh+":"+retry;
  const needProgress=published&&stage?.stage==="closed"&&!hidden;
  useEffect(()=>{
    if(!needProgress||!divisionId)return;
    const abort=new AbortController();
    const url="/api/event-studio/run?"+new URLSearchParams({event:event.id,division:divisionId,view:"pilot-guide"});
    fetch(url,{signal:abort.signal,cache:"no-store"})
      .then(async r=>{
        if(!r.ok)throw Error();
        const {progress}=await r.json() as {progress:PilotMatchProgress};
        if(!abort.signal.aborted)setLoaded({key,progress});
      }).catch(()=>{if(!abort.signal.aborted)setLoaded({key,error:true});});
    return ()=>abort.abort();
  },[needProgress,event.id,key,divisionId]);
  if(hidden)return <button className="es-secondary" type="button" onClick={()=>setHidden(false)}>Show tournament guide</button>;
  const active=loaded?.key===key?loaded:undefined;
  const deadline=registered?.closesAt?new Intl.DateTimeFormat("en-GB",{
    dateStyle:"medium",timeStyle:"short",timeZone:event.draft.timezone,
  }).format(new Date(registered.closesAt*1000))+" ("+event.draft.timezone+")":undefined;
  const next=pilotGuide({published,issue:issues[0],registration:stage?.stage,registrationDetail:stage?.detail,
    confirmed:registered?.counts?.confirmed??0,deadline,progress:active?.progress});
  if(!published&&!issues.length&&venueReady===false&&onVenue)return <section className="es-pilot-guide" aria-label="Tournament guide">
    <h2>Set up your venue courts</h2>
    <p>Add court names and opening hours once. You’ll use these same courts to assign matches.</p>
    <button className="es-primary" type="button" disabled={busy} onClick={onVenue}>Set up venue courts</button>
    <button className="es-secondary" type="button" disabled={busy} onClick={onCourtBoard??onVenue}>Open court board privately</button>
    <button className="es-back" type="button" disabled={busy} onClick={()=>onStep("publish",divisionId)}>Review the event page</button>
  </section>;
  return <section className="es-pilot-guide" aria-label="Tournament guide">
    <p className="es-kicker">{next.step===8?"Finish the event":"Next step"}</p>
    {eligible.length>1&&<label>Guide division<select value={divisionId??""} onChange={e=>onSelect(e.target.value)}>
      {eligible.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>}
    <div aria-live="polite">
      <h2>{published&&division?.kind==="team"?"Run the team division":needProgress&&active?.error?"Couldn’t check match-day progress":next.title}</h2>
      <p>{published&&division?.kind==="team"?"Use the team desk for the format, captains, lineups, courts and verified team results.":needProgress&&active?.error?"Refresh the guide or use the Live tools as usual. Your event hasn’t changed.":next.detail}</p>
    </div>
    {published&&division?.kind==="team"?<button className="es-primary" type="button" disabled={busy} onClick={()=>onStep("setup",divisionId)}>Open team desk</button>:next.action?<button className="es-primary" type="button" disabled={busy} onClick={()=>next.action&&onStep(next.action,divisionId)}>{next.label}</button>:
      needProgress&&active?.error?<button className="es-primary" type="button" onClick={()=>setRetry(n=>n+1)}>Refresh guide</button>:
      !workspace&&published?<button className="es-secondary" type="button" disabled={busy} onClick={()=>onStep("entries",divisionId)}>Open Players</button>:null}
    {!published&&onCourtBoard&&<button className="es-secondary" type="button" disabled={busy} onClick={onCourtBoard}>Open court board privately</button>}
    <details className="es-pilot-steps">
      <summary>See the full walkthrough</summary>
      <ol>
        {["Prepare privately; publish the page when ready","Set up and open entries","Invite players","Check in players, lock the draw and schedule courts",
          "Rehearse and confirm Go Live","Run matches and verify scores","Publish verified results","Sign off and download the receipt"].map((step,i)=>
            <li key={step} aria-current={i+1===next.step?"step":undefined}>{step}</li>)}
      </ol>
      <button className="es-secondary" type="button" onClick={()=>setHidden(true)}>Hide guide for this visit</button>
    </details>
  </section>;
}
