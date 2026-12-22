"use client";
import {useTeamLocale} from "./team-locale";


import { useState, type FormEvent } from "react";
import { divisionKinds } from "@/lib/events/competition";
import { displayDate, type EventDraft } from "@/lib/events/model";
import { forecastEvent, type Forecast } from "@/lib/rehearsal/event-forecast";
import { MAX_EXPECTED_ENTRIES, type ConfirmedRoster } from "@/lib/rehearsal/draft";
import { timeText, type Plan } from "@/lib/scheduling/planner";

type Props={draft:EventDraft;plan:Plan;eventId?:string;published:boolean;onApply?:(plan:Plan)=>void};
export default function EventTiming({draft,plan,eventId,published,onApply}:Props){
  const {t:tr,locale,game:localGame,message:localMessage}=useTeamLocale();
  const [mode,setMode]=useState<"expected"|"confirmed">("expected"), [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Forecast>(),[error,setError]=useState("");
  const timing=plan.timing??{minutes:20,rest:10};
  async function estimate(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    const data=new FormData(e.currentTarget);
    setBusy(true);setError("");setResult(undefined);
    try{
      const counts=Object.fromEntries(draft.divisions.map(d=>[d.id,Number(data.get(d.id))]));
      let roster:ConfirmedRoster|undefined;
      if(mode==="confirmed"&&eventId){
        const response=await fetch("/api/event-studio/entries?view=rehearsal&event="+encodeURIComponent(eventId),{cache:"no-store"});
        const body=await response.json();
        if(!response.ok)throw new Error(body.error||"Couldn’t load confirmed entries.");
        roster=body.roster;
      }
      await new Promise(resolve=>window.setTimeout(resolve,25));
      setResult(forecastEvent(draft,plan,{minutes:Number(data.get("minutes")),rest:Number(data.get("rest"))},counts,data.has("overlap"),roster,data.has("divisionTiming")));
    }catch(err){setError(err instanceof Error?err.message:"Couldn’t estimate this event.");}
    finally{setBusy(false);}
  }
  const windowText=(w:{date:string;start:number;end:number})=>displayDate(w.date)+" · "+timeText(w.start)+"–"+timeText(w.end);
  if(draft.divisions.some(d=>d.kind==="rotational-doubles"))return <section className="es-schedule-panel es-forecast"><h2>{tr("Suggested event timing")}</h2><p>{tr("Rotational doubles needs its own private rehearsal; combined rehearsal is not yet enabled.")}</p><p>{tr("For rotational doubles, prepare the player list and preview the rounds to suggest court times.")}</p></section>;
  return <section className="es-schedule-panel es-forecast">
    <div><p className="es-kicker">{tr("All divisions together")}</p><h2>{tr("How long will the event take?")}</h2>
      <p>{tr("Get a suggested day count, start and finish times before moving individual matches.")}</p></div>
    {!draft.divisions.length||!draft.date?<p>{tr("Add an event date and at least one division to get a timing estimate.")}</p>:<>
      <p><strong>{plan.courts.length} {plan.courts.length===1?tr("court"):tr("courts")}</strong> {tr("· Times in")} {draft.timezone}{tr(". Extra days reuse the last open day’s hours. Check the venue before using them.")}</p>
      <form aria-label={tr("Event timing assumptions")} onSubmit={e=>void estimate(e)} onChange={()=>{setResult(undefined);setError("");}}>
        <fieldset className="es-forecast-form" disabled={busy}>
          {published&&eventId&&<label>{tr("Entries")}<select value={mode} onChange={e=>setMode(e.target.value==="confirmed"?"confirmed":"expected")}>
            <option value="expected">{tr("Expected entries")}</option><option value="confirmed">{tr("Confirmed entries")}</option></select></label>}
          <div className="es-schedule-actions">
            <label>{tr("Minutes per match")}<input name="minutes" required type="number" min={5} max={120} step={1} defaultValue={timing.minutes}/></label>
            <label>{tr("Rest in minutes")}<input name="rest" required type="number" min={0} max={240} defaultValue={timing.rest}/></label>
          </div>
          {mode==="expected"&&<details open={draft.divisions.some(d=>d.capacity!==null&&d.capacity>MAX_EXPECTED_ENTRIES)||undefined}>
            <summary>{tr("Expected field sizes ·")} {draft.divisions.length} {draft.divisions.length===1?tr("division"):tr("divisions")}</summary>
            <div className="rh-draft-fields">{draft.divisions.map(d=>{
              const max=Math.min(d.capacity??MAX_EXPECTED_ENTRIES,MAX_EXPECTED_ENTRIES);
              return <label key={d.id}>{d.name} <small>{tr(divisionKinds[d.kind].units)}</small>
                <input name={d.id} required min={2} max={max} type="number" defaultValue={Math.min(d.capacity??8,max)}/>
                {(d.capacity??0)>max&&<small>{tr("Estimate capped at")} {max} {tr("entries per division.")}</small>}</label>;
            })}</div>
            <label className="rh-check"><input name="overlap" type="checkbox"/> {tr("Test a few players entering several divisions")}</label>
          </details>}
          {!!plan.rules.length&&<label className="rh-check"><input name="divisionTiming" type="checkbox"/> {tr("Use saved division timing overrides")}</label>}
          <p>{mode==="expected"?tr("Expected entries use fictional players."):tr("Confirmed entries let us check players who enter more than one division.")}</p>
          <button type="submit" className="es-primary rh-guide-inline">{busy?tr("Checking the whole event…"):tr("Estimate event timing")}</button>
        </fieldset>
      </form>
    </>}
    {error&&<p role="alert" className="es-error">{localMessage(error)}</p>}
    {result&&<div className="es-forecast-result" role="region" aria-label={tr("Suggested event timing")}>
      <h3>{result.fit?(locale==="zh-Hans"?`${result.days.length} 天比赛`:result.days.length+" "+(result.days.length===1?"day of play":"days of play")):tr("This field does not fit the checked windows")}</h3>
      <p>{result.matches} {tr("court slots ·")} {result.entries} {tr("division entries")}{result.confirmedPlayers!==undefined?" · "+result.confirmedPlayers+" distinct confirmed players":""}
        {result.unplaced?" · "+result.unplaced+" slots still unplaced":""}</p>
      <ul>{result.days.map(row=><li key={row.date}>{windowText(row)}</li>)}</ul>
      <details open={result.divisions.length<=4||undefined}><summary>{tr("Suggested times by division")}</summary>
        <div className="rh-pool-table-scroll"><table><thead><tr><th scope="col">{tr("Division")}</th><th scope="col">{tr("Timing used")}</th><th scope="col">{tr("Starts and finishes")}</th></tr></thead>
          <tbody>{result.divisions.map(d=><tr key={d.id}><th scope="row">{d.name}</th><td>{d.minutes} {tr("min match ·")} {d.rest} {tr("min rest")}</td><td>{d.times.map(t=><div key={t.date}>{windowText(t)}</div>)}
            {!d.times.length?tr("No matches placed"):""}{d.unplaced>0&&<div>{d.unplaced} {tr("still unplaced")}</div>}</td></tr>)}</tbody></table></div>
      </details>
      <p>{tr("This is a planning estimate, not promised match times. It uses saved constraints and court reservations, but does not carry over manual match pins. Treat programme activities that need courts as reservations. Saving the suggestion updates draft defaults without replacing any division overrides.")}</p>
      {result.fit&&onApply&&<button className="es-secondary rh-guide-inline" type="button" onClick={()=>{onApply(result.plan);setResult(undefined);}}>{tr("Use suggested days and timing in draft")}</button>}
    </div>}
  </section>;
}

