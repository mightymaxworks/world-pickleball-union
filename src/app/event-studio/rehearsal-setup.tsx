"use client";
import {useRehearsalLocale} from "./rehearsal-locale";


import { type View } from "@/lib/events/workspace";
import { useEffect, useState, type FormEvent } from "react";
import { drawFormats, divisionKinds } from "@/lib/events/competition";
import type { EventDraft, EventRecord } from "@/lib/events/model";
import { draftFixture, MAX_EXPECTED_ENTRIES, type ConfirmedRoster, type DraftSource } from "@/lib/rehearsal/draft";
import { keepRehearsalPreferences, readRehearsalPreferences, type RehearsalPreferences } from "@/lib/rehearsal/preferences";
import { clock, dayLabel } from "@/lib/rehearsal/schedule";
import type { Fixture } from "@/lib/rehearsal/fixture";
import type { ScheduleWorkspace } from "@/lib/scheduling/service";
import RehearsalHeading from "./rehearsal-heading";
import RehearsalProgress from "./rehearsal-progress";

export default function RehearsalSetup({draft,event,onSaveEvent,savingEvent,eventError,onClose,onOpenSchedule,onStart,pending,runError,destination,initialPlan,previewTiming,useDivisionTiming,embedded=false}:{draft:EventDraft;event?:EventRecord;
  onSaveEvent:()=>void;savingEvent:boolean;eventError?:string;onClose:()=>void;onOpenSchedule:()=>void;onStart:(fixture:Fixture,source:DraftSource)=>void;pending:boolean;runError?:string;destination?:View;initialPlan?:string;previewTiming?:{minutes:number;rest:number};useDivisionTiming?:boolean;embedded?:boolean}){
  const {t,locale,date,message}=useRehearsalLocale();
  const [state,setState]=useState<{workspace?:ScheduleWorkspace;error?:string;preferences?:RehearsalPreferences}>({});
  const [planId,setPlanId]=useState(initialPlan??"");
  const [mode,setMode]=useState<"expected"|"confirmed">("expected");
  const [error,setError]=useState("");
  const [loadingRoster,setLoadingRoster]=useState(false);
  const [retry,setRetry]=useState(0);
  const eventId=event?.id;
  useEffect(()=>{
    if(!eventId)return;
    const controller=new AbortController();
    fetch("/api/event-studio/schedule?event="+encodeURIComponent(eventId),{signal:controller.signal,cache:"no-store"}).then(async response=>{
      const item=await response.json();
      if(!response.ok)throw new Error(item.error||"Couldn’t load your schedule.");
      if(item.eventRevision!==event?.revision)throw new Error("The event changed in another tab. Reload Event Studio to rehearse the latest draft.");
      if(controller.signal.aborted)return;
      const preferences=readRehearsalPreferences(eventId);
      setPlanId(initialPlan??preferences.plan??"");
      setMode(preferences.mode==="confirmed"&&event?.publishedRevision!==null?"confirmed":"expected");
      setState({workspace:item,preferences});
    }).catch(err=>{if(!controller.signal.aborted)setState({error:err.message});});
    return ()=>controller.abort();
  },[eventId,event?.revision,event?.publishedRevision,initialPlan,retry]);
  const ws=state.workspace,plan=ws?.book.plans.find(p=>p.id===planId)??ws?.book.plans[0];
  const saved=state.preferences;
  const savedTiming=saved?.plan===plan?.id?saved:undefined;
  const defaultTiming=previewTiming??plan?.timing??(draft.divisions.every(d=>plan?.rules.some(r=>r.division===d.id))?plan?.rules[0]:undefined);
  const hasRotation=draft.divisions.some(d=>d.kind==="rotational-doubles");
  const ready=!hasRotation&&!!event&&!!ws&&!!plan?.windows.length&&!!draft.venue.trim()&&!!draft.date&&plan.days[0]===draft.date&&!!draft.divisions.length;
  function remember(form:FormData,entryMode=mode){
    if(!eventId||!plan)return;
    const minutes=Number(form.get("minutes")),rest=Number(form.get("rest"));
    const update:RehearsalPreferences={plan:plan.id,mode:entryMode,divisionTiming:form.has("divisionTiming")};
    if(form.get("minutes")&&Number.isInteger(minutes)&&minutes>=5&&minutes<=120)update.minutes=minutes;
    if(form.get("rest")&&Number.isInteger(rest)&&rest>=0&&rest<=240)update.rest=rest;
    if(entryMode==="expected"){
      update.overlap=form.has("overlap");
      update.counts=Object.fromEntries(draft.divisions.flatMap(d=>{
        const n=Number(form.get(d.id));
        return Number.isInteger(n)&&n>=2&&n<=Math.min(d.capacity??MAX_EXPECTED_ENTRIES,MAX_EXPECTED_ENTRIES)?[[d.id,n]]:[];
      }));
    }
    keepRehearsalPreferences(eventId,update);
  }
  async function run(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!ready||!event||!ws||!plan||pending||loadingRoster)return;
    const form=new FormData(e.currentTarget),source={event,plan,revision:ws.revision,book:ws.book};
    const timing={minutes:Number(form.get("minutes")),rest:Number(form.get("rest"))};
    const counts=Object.fromEntries(draft.divisions.map(d=>[d.id,Number(form.get(d.id))]));
    remember(form);setError("");
    try{
      let roster:ConfirmedRoster|undefined;
      if(mode==="confirmed"){
        setLoadingRoster(true);
        const response=await fetch("/api/event-studio/entries?view=rehearsal&event="+encodeURIComponent(event.id),{cache:"no-store"});
        const item=await response.json();
        if(!response.ok)throw new Error(item.error||"Couldn’t load the confirmed entrants.");
        if(item.revision!==event.revision)throw new Error("This draft changed. Reload the event before running rehearsal.");
        roster=item.roster;
      }
      onStart(draftFixture(source,timing,counts,roster,mode==="expected"&&form.has("overlap"),form.has("divisionTiming")),source);
    }catch(err){setError(err instanceof Error?err.message:"Couldn’t prepare the rehearsal.");}
    finally{setLoadingRoster(false);}
  }
  const nextView=destination?({home:"Overview",entries:"Players",groups:"Draw",courts:"Courts",draw:"Draw",results:"Results"} as const)[destination]:undefined;
  return <section className="es-rehearsal">
    {!embedded&&<button className="es-back" type="button" onClick={onClose}>{t("Back to tournament")}</button>}
    <RehearsalHeading title={t("Set up rehearsal")} summary={[draft.title||t("Untitled tournament"),draft.venue].filter(Boolean).join(" · ")}/>
    <p className="es-rehearsal-setup-guide" role="status">{nextView?
      <>{locale==="zh-Hans"?<>开始演练以打开<strong>{t(nextView)}</strong>，设置完成后将直接进入。</>:<>Start a rehearsal to open <strong>{nextView}</strong>. You’ll go straight there after setup.</>}</>:
      t("Choose your entries and start once to unlock the rehearsal views.")} {t("Nothing goes live.")}</p>
    {!embedded&&<RehearsalProgress step={1}/>}
    {!event?<div className="rh-panel"><h2>{t("Save your current draft first")}</h2><p>{t("Rehearsal starts from a saved tournament. Saving a draft does not publish it.")}</p>
      <button className="es-primary" type="button" disabled={savingEvent} onClick={onSaveEvent}>{savingEvent?t("Saving…"):t("Save event draft")}</button>
      {eventError&&<p role="alert">{message(eventError)}</p>}</div>:
    state.error?<div className="rh-panel"><p role="alert">{message(state.error)}</p><button className="es-secondary" onClick={()=>{setState({});setRetry(x=>x+1);}}>{t("Try again")}</button></div>:
    !ws?<p role="status">{t("Loading your schedule…")}</p>:<>
      {!ready&&<div className="rh-panel">
        <h2>{t("Before you can start")}</h2>
        {hasRotation?<p>{t("Use Players → Preview rounds for rotational doubles. Combined rehearsal is not yet enabled.")}</p>:!draft.date||!draft.venue.trim()||!draft.divisions.length?<p>{t("Add a date, venue and at least one division in Event settings.")}</p>:
          <><p>{plan?.days[0]!==draft.date?t("The saved schedule must start on your event date."):t("Add court hours to your saved schedule.")}</p>
            <button className="es-primary" type="button" onClick={onOpenSchedule}>{t("Open schedule setup")}</button></>}
      </div>}
      {ws.book.plans.length>1&&<label>{t("Saved schedule")}<select value={plan?.id} onChange={e=>{setPlanId(e.target.value);if(eventId)keepRehearsalPreferences(eventId,{plan:e.target.value,minutes:undefined,rest:undefined,divisionTiming:undefined});setError("");}}>{ws.book.plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {ready&&<form className="rh-panel" key={plan?.id} onSubmit={e=>void run(e)} onChange={e=>{const form=new FormData(e.currentTarget);remember(form,form.get("entries")==="confirmed"?"confirmed":"expected");}}>
        <h2>{t("Choose your entries, then start")}</h2>
        <p>{t("Your setup inputs are remembered in this browser. Practice scores and moves are not saved on refresh.")}</p>
        <label>{t("Entries")}<select name="entries" value={mode} onChange={e=>{setMode(e.target.value==="confirmed"?"confirmed":"expected");setError("");}}>
          <option value="expected">{t("Expected entries")}</option><option value="confirmed" disabled={event.publishedRevision===null}>{t("Confirmed players")}</option></select></label>
        <p>{mode==="expected"?t("Use fictional entries to check match volume and court time. This can’t confirm which real players will clash."):t("Use a private snapshot of confirmed entries. Pending entries aren’t included and all results remain simulated.")}</p>
        {mode==="expected"&&<div className="rh-draft-fields">{draft.divisions.map(d=><label key={d.id}>{d.name} <span>{t(drawFormats[d.format])}</span>
          <input name={d.id} type="number" min={2} max={Math.min(d.capacity??MAX_EXPECTED_ENTRIES,MAX_EXPECTED_ENTRIES)} required defaultValue={Math.min(saved?.counts?.[d.id]??d.capacity??8,d.capacity??MAX_EXPECTED_ENTRIES,MAX_EXPECTED_ENTRIES)} />
          <small>{t("Expected")} {t(divisionKinds[d.kind].units)}{d.capacity===null?"":locale==="zh-Hans"?` · 草稿上限 ${d.capacity}`:` · Draft limit ${d.capacity}`}</small></label>)}</div>}
        {mode==="expected"&&<label className="rh-check"><input type="checkbox" name="overlap" defaultChecked={saved?.overlap??false}/> {t("Stress-test fictional players entering several divisions")}</label>}
        <details key={String(!!defaultTiming)}>
          <summary>{t("Match length and rest time")}</summary>
          <div className="rh-inputs">
            <label>{t("Minutes per match if not set for a division")}<input name="minutes" type="number" min={5} max={120} step={1} required defaultValue={previewTiming?.minutes??savedTiming?.minutes??defaultTiming?.minutes??20}/></label>
            <label>{t("Minimum rest in minutes if not set for a division")}<input name="rest" type="number" min={0} max={240} required defaultValue={previewTiming?.rest??savedTiming?.rest??defaultTiming?.rest??15}/></label>
            <label className="rh-check"><input type="checkbox" name="divisionTiming" defaultChecked={useDivisionTiming??savedTiming?.divisionTiming??true}/> {t("Use saved division timing overrides")}</label>
            <p>{t("Division day and court limits apply either way.")}</p>
          </div>
        </details>
        {error&&<p className="es-error" role="alert">{message(error)}</p>}
        {runError&&!error&&<p className="es-error" role="alert">{message(runError)}</p>}
        <button className="es-primary rh-guide-inline" type="submit" disabled={pending||loadingRoster}>{loadingRoster?t("Loading confirmed players…"):pending?t("Checking…"):t("Start rehearsal")}</button>
      </form>}
      {ready&&plan&&<details className="es-rehearsal-inline-details"><summary>{t("Court plan details")}</summary>
        <p>{plan.days.map(d=>locale==="zh-Hans"?date(d):dayLabel(d)).join(", ")} · {plan.courts.length} {plan.courts.length===1?t("court"):t("courts")} · {draft.timezone}</p>
        {ws.revision===0&&<p>{t("Using default court hours.")}</p>}
        <ul>{plan.windows.map(w=><li key={w.date+w.court}>{locale==="zh-Hans"?date(w.date):dayLabel(w.date)} · {plan.courts.find(c=>c.id===w.court)?.name} · {clock(w.start)}–{clock(w.end)}</li>)}
          {plan.bookings.map(b=><li key={b.id}>{t("Reserved ·")} {b.name} · {locale==="zh-Hans"?date(b.date):dayLabel(b.date)} · {clock(b.start+b.minutes)}</li>)}</ul>
        <button className="es-secondary" type="button" onClick={onOpenSchedule}>{t("Change days or court hours")}</button>
      </details>}
    </>}
  </section>;
}


