"use client";

import { useEffect, useState } from "react";
import { displayDate } from "@/lib/events/model";
import { timeText, type ProgrammeWindow, type SchedulePublication } from "@/lib/scheduling/planner";
import type { eventScheduleBoard } from "@/lib/tournaments/service";

type PublicPreview={revision:number; stage?:SchedulePublication["stage"]; windows:(ProgrammeWindow&{name:string})[]};
type CourtBoard=Awaited<ReturnType<typeof eventScheduleBoard>>;
type PublicationChoice="programme"|"fixtures";

export default function SchedulePublishing({event,url}:{event:string;url?:string}) {
  const [preview,setPreview]=useState<{programme:PublicPreview;board:CourtBoard}>();
  const [choice,setChoice]=useState<PublicationChoice>();
  const [refresh,setRefresh]=useState(0);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    if(!url)return;
    const controller=new AbortController();
    const options={signal:controller.signal,cache:"no-store" as const};
    const id=encodeURIComponent(event);
    Promise.all([
      fetch("/api/event-studio/schedule?view=publication&event="+id,options),
      fetch("/api/event-studio/run?view=schedule&event="+id,options),
    ]).then(async ([programme,board])=>{
      if(!programme.ok||!board.ok)throw new Error();
      const [p,b]=await Promise.all([programme.json(),board.json()]);
      if(!controller.signal.aborted)setPreview({programme:p,board:b});
    }).catch(()=>{if(!controller.signal.aborted)setError("Couldn’t load the schedule preview.");});
    return ()=>controller.abort();
  },[event,url,refresh]);

  const fixtures=preview?.board.matches.filter(m=>m.court&&m.time).sort((a,b)=>a.day.localeCompare(b.day)||a.time!.localeCompare(b.time!))??[];
  async function publish(){
    if(!preview||!choice||saving)return;
    setSaving(true);setError("");setNotice("");
    try{
      const r=await fetch("/api/event-studio/schedule",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:choice==="programme"?"publish-programme":"publish-fixtures",revision:preview.programme.revision,basis:preview.board.publicationBasis})});
      const data=await r.json();
      if(!r.ok){setError(data.error??"Couldn’t publish the schedule.");return;}
      setNotice(choice==="programme"?"Provisional programme published.":"Detailed fixtures are public.");
      setChoice(undefined);setPreview(undefined);setRefresh(n=>n+1);
    }catch{setError("Couldn’t publish the schedule. Check the public page before retrying.");}
    finally{setSaving(false);}
  }
  function reload(){setChoice(undefined);setError("");setPreview(undefined);setRefresh(n=>n+1);}
  if(!url)return <p>Publish the event page first. Then return here to share its schedule.</p>;
  const stage=preview?.programme.stage;
  return <div className="es-schedule-publication es-fields">
    <p><strong>{stage==="private"?"Schedule private":stage==="programme"?"Provisional programme public":
      stage==="fixtures"||preview&&fixtures.length?"Detailed fixtures public":"Schedule pending"}</strong></p>
    {!preview&&!error&&<p role="status">Loading spectator preview…</p>}
    {error&&<div role="alert"><p>{error}</p><button type="button" className="es-secondary" onClick={reload}>Reload preview</button></div>}
    {notice&&<p role="status">{notice}</p>}
    {preview&&!choice&&<div className="es-reg-actions">
      {stage!=="fixtures"&&(stage!==undefined||!fixtures.length)&&<button type="button" className="es-secondary"
        onClick={()=>setChoice("programme")} disabled={!preview.programme.revision||!preview.programme.windows.length}>Preview provisional programme</button>}
      <button type="button" className="es-primary" onClick={()=>setChoice("fixtures")} disabled={!fixtures.length}>Preview detailed fixtures</button>
    </div>}
    {preview&&choice&&<section aria-label="Spectator schedule preview">
      {choice==="programme"?<>
        <h3>Provisional programme</h3><p>Spectators will see expected playing windows by division.</p>
        <ul>{preview.programme.windows.map(w=><li key={w.division+":"+w.date}>{w.name} · {displayDate(w.date)} · {timeText(w.start)}–{timeText(w.end)}</li>)}</ul>
      </>:<>
        <h3>Detailed fixtures</h3><p>Spectators will see confirmed courts and times. Future saved court changes will appear on the public schedule.</p>
        <ul>{fixtures.map(m=><li key={m.id}>{m.divisionName} · {displayDate(m.day)} · {m.time} · {m.court}</li>)}</ul>
      </>}
      <div className="es-reg-actions">
        <button type="button" className="es-primary" disabled={saving} onClick={()=>void publish()}>
          {saving?"Publishing…":choice==="programme"?"Publish provisional programme":"Publish detailed fixtures"}
        </button>
        <button type="button" className="es-secondary" disabled={saving} onClick={()=>setChoice(undefined)}>Back to publishing</button>
      </div>
    </section>}
    <a href={url+"#match-day"} target="_blank" rel="noreferrer">Open public schedule</a>
  </div>;
}
