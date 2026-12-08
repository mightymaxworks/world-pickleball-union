"use client";

import { useEffect, useRef, useState } from "react";
import WorkspacePanel from "./workspace-panel";

export type DelayChange={id:string;label:string;before:string;after:string};
export type DelayReview={changes:DelayChange[];receipt:string;note?:string};
export type DelayResult<T>={value:T}|{error:string;stale?:boolean};

export default function CourtDelayPanel({court,time,scope,practice=false,preview,confirm,onClose}:{
  court:string;time:string;scope:string;practice?:boolean;
  preview:(minutes:number)=>Promise<DelayResult<DelayReview>>;
  confirm:(minutes:number,review:DelayReview)=>Promise<DelayResult<undefined>>;
  onClose:()=>void;
}){
  const [minutes,setMinutes]=useState(15);
  const [custom,setCustom]=useState(false);
  const amountRef=useRef<HTMLInputElement>(null),reviewRef=useRef<HTMLDivElement>(null);
  const [review,setReview]=useState<DelayReview>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{if(custom)amountRef.current?.focus();},[custom]);
  useEffect(()=>{if(review)reviewRef.current?.focus();},[review]);
  return <WorkspacePanel title="Running late?" onClose={onClose} busy={busy}>
    <p className="es-delay-context"><strong>{court}</strong> · First affected match at <time>{time}</time></p>
    {!review&&<p>{scope}</p>}
    <form className="es-fields es-delay-form" aria-busy={busy} onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      setBusy(true);setError("");
      try{
        if(!review){
          const result=await preview(minutes);
          if("error" in result)setError(result.error);
          else setReview(result.value);
          return;
        }
        const result=await confirm(minutes,review);
        if("error" in result){
          setError(result.error);
          if(result.stale)setReview(undefined);
        }else onClose();
      }catch{
        setError(review?"Couldn’t confirm the delay. Check the current schedule before trying again.":"Couldn’t preview the delay. Try again.");
        if(review)setReview(undefined);
      }finally{setBusy(false);}
    }}>
      {!review?<fieldset className="es-delay-choices" disabled={busy}>
        <legend>How much time do you need?</legend>
        <div className="es-delay-presets">{[5,10,15].map(n=><button key={n} type="button" className="es-secondary"
          aria-pressed={!custom&&minutes===n} onClick={()=>{setCustom(false);setMinutes(n);setError("");}}>{n} min</button>)}
          <button type="button" className="es-secondary" aria-pressed={custom} onClick={()=>{setCustom(true);setError("");}}>Custom</button>
        </div>
        {custom&&<label>Delay in minutes<input ref={amountRef} required type="number" min={1} max={180} step={1} inputMode="numeric" value={Number.isNaN(minutes)?"":minutes}
          onChange={e=>setMinutes(e.target.valueAsNumber)}/></label>}
      </fieldset>:
      <div ref={reviewRef} className="es-court-change-review es-delay-review" role="region" aria-label="Matches that will move" tabIndex={0}>
        <p role="status"><strong>{review.changes.length} {review.changes.length===1?"match":"matches"} will move.</strong> Nothing has changed yet.</p>
        <p>Matches in play stay where they are.</p>
        {review.note&&<p>{review.note}</p>}
        <ul>{review.changes.map(change=><li key={change.id}>
          <b>{change.label}</b><div className="es-delay-time-pair">
          <span className="es-delay-time">Before <time>{change.before}</time></span><span aria-hidden="true">→</span>
          <span className="es-delay-time">After <time>{change.after}</time></span></div>
        </li>)}</ul>
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setError("");setReview(undefined);}}>Change delay</button>
      </div>}
      {error&&<p className="es-error" role="alert">{error}</p>}
      <div className="es-delay-footer"><button className="es-primary" type="submit" disabled={busy}>{busy?(review?"Confirming…":"Checking…"):review?(practice?"Apply in rehearsal":"Apply to live schedule"):"Preview delay"}</button></div>
    </form>
  </WorkspacePanel>;
}
