"use client";
import {useCourtLocale} from "./court-locale";


import { useEffect, useState } from "react";
import { timeText, type ProgrammeWindow, type SchedulePublication } from "@/lib/scheduling/planner";

type PublicPreview={revision:number;eventRevision:number;publishedRevision:number|null;stage?:SchedulePublication["stage"];basis?:string;
  windows:(ProgrammeWindow&{name:string})[];fixtures:{id:string;divisionName:string;day:string;time:string;court:string;matchCode:string}[]};
type PublicationChoice="programme"|"fixtures";

export default function SchedulePublishing({event,url,quiet=false}:{event:string;url?:string;quiet?:boolean}) {
  const {t,date}=useCourtLocale();
  const [preview,setPreview]=useState<PublicPreview>();
  const [choice,setChoice]=useState<PublicationChoice>();
  const [refresh,setRefresh]=useState(0);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const options={signal:controller.signal,cache:"no-store" as const};
    const id=encodeURIComponent(event);
    fetch("/api/event-studio/schedule?view=publication&event="+id,options).then(async response=>{
      if(!response.ok)throw new Error();
      const p=await response.json() as PublicPreview;
      if(!controller.signal.aborted)setPreview(p);
    }).catch(()=>{if(!controller.signal.aborted)setError("Couldn’t load the schedule preview.");});
    return ()=>controller.abort();
  },[event,url,refresh]);

  const fixtures=preview?.fixtures.slice().sort((a,b)=>a.day.localeCompare(b.day)||a.time!.localeCompare(b.time!))??[];
  async function publish(){
    if(!url||!preview||!choice||saving)return;
    setSaving(true);setError("");setNotice("");
    try{
      const r=await fetch("/api/event-studio/schedule",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:choice==="programme"?"publish-programme":"publish-fixtures",revision:preview.revision,basis:preview.basis,eventRevision:preview.eventRevision,publishedRevision:preview.publishedRevision,confirmed:true})});
      const data=await r.json();
      if(!r.ok){setError(data.error??"Couldn’t publish the schedule.");return;}
      setNotice(choice==="programme"?"Provisional programme published.":"Detailed fixtures are public.");
      setChoice(undefined);setPreview(undefined);setRefresh(n=>n+1);
    }catch{setError("Couldn’t publish the schedule. Check the public page before retrying.");}
    finally{setSaving(false);}
  }
  function reload(){setChoice(undefined);setError("");setPreview(undefined);setRefresh(n=>n+1);}

  const stage=preview?.stage;
  if(quiet&&(!preview&&!error||preview&&!stage))return null;
  return <div className="es-schedule-publication es-fields">
    <h2>{t("Schedule visibility")}</h2>
    {!url&&<p>{t("Your preview is private. Publish the event page separately before sharing this schedule.")}</p>}
    <p><strong>{stage==="private"?t("Schedule private"):stage==="programme"?t("Provisional programme public"):
      stage==="fixtures"||preview&&fixtures.length?t("Detailed fixtures public"):t("Schedule pending")}</strong></p>
    {!preview&&!error&&<p role="status">{t("Loading spectator preview…")}</p>}
    {error&&<div role="alert"><p>{t(error)}</p><button type="button" className="es-secondary" onClick={reload}>{t("Reload preview")}</button></div>}
    {notice&&<p role="status">{t(notice)}</p>}
    {preview&&!error&&<button type="button" className="es-secondary" onClick={reload}>{t("Refresh schedule preview")}</button>}
    {preview&&!choice&&<div className="es-reg-actions">
      {stage!=="fixtures"&&(stage!==undefined||!fixtures.length)&&<button type="button" className="es-secondary"
        onClick={()=>setChoice("programme")} disabled={!preview.revision||!preview.windows.length}>{t("Preview provisional programme")}</button>}
      <button type="button" className="es-primary" onClick={()=>setChoice("fixtures")} disabled={!url||!fixtures.length}>{t("Preview detailed fixtures")}</button>
    </div>}
    {preview&&choice&&<section aria-label={t("Spectator schedule preview")}>
      {choice==="programme"?<>
        <h3>{t("Provisional programme")}</h3><p>{t("Spectators will see expected playing windows by division.")}</p>
        <ul>{preview.windows.map(w=><li key={w.division+":"+w.date}>{w.name} · {date(w.date)} · {timeText(w.start)}–{timeText(w.end)}</li>)}</ul>
      </>:<>
        <h3>{t("Detailed fixtures")}</h3><p>{t("Spectators will see confirmed courts and times. Future saved court changes will appear on the public schedule.")}</p>
        <ul>{fixtures.map(m=><li key={m.id}>{m.divisionName} · {m.matchCode} · {date(m.day)} · {m.time} · {m.court}</li>)}</ul>
      </>}
      <div className="es-reg-actions">
        <button type="button" className="es-primary" disabled={saving||!url} onClick={()=>void publish()}>
          {saving?t("Publishing…"):choice==="programme"?t("Publish provisional programme"):t("Publish detailed fixtures")}
        </button>
        <button type="button" className="es-secondary" disabled={saving} onClick={()=>setChoice(undefined)}>{t("Back to publishing")}</button>
      </div>
    </section>}
    {url&&<a href={url+"#match-day"} target="_blank" rel="noreferrer">{t("Open public schedule")}</a>}
  </div>;
}
