"use client";

import { useState } from "react";
import WorkspacePanel from "./workspace-panel";

export type DelayChange={id:string;label:string;before:string;after:string};
export type DelayReview={changes:DelayChange[];receipt:string};
type Result<T>={value:T}|{error:string;stale?:boolean};

export default function CourtDelayPanel({court,time,scope,practice=false,preview,confirm,onClose}:{
  court:string;time:string;scope:string;practice?:boolean;
  preview:(minutes:number)=>Promise<Result<DelayReview>>;
  confirm:(minutes:number,review:DelayReview)=>Promise<Result<undefined>>;
  onClose:()=>void;
}){
  const [minutes,setMinutes]=useState(15);
  const [review,setReview]=useState<DelayReview>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <WorkspacePanel title="Preview delay" onClose={onClose} busy={busy}>
    <p><strong>{court} · {time}</strong></p>
    <p>{scope}</p>
    <form className="es-fields" aria-busy={busy} onSubmit={async e=>{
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
      {!review?<label>Delay in minutes<input required type="number" min={1} max={180} step={1} value={Number.isNaN(minutes)?"":minutes}
        onChange={e=>setMinutes(e.target.valueAsNumber)} disabled={busy}/></label>:
      <div className="es-court-change-review" role="region" aria-label="Matches that will move" tabIndex={0}>
        <p role="status"><strong>{review.changes.length} {review.changes.length===1?"match":"matches"} will move.</strong> Nothing has changed yet.</p>
        <ul>{review.changes.map(change=><li key={change.id}>
          <b>{change.label}</b><span><span className="es-delay-time">Before <time>{change.before}</time></span>{" → "}
            <span className="es-delay-time">After <time>{change.after}</time></span></span>
        </li>)}</ul>
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setError("");setReview(undefined);}}>Change delay</button>
      </div>}
      {error&&<p className="es-error" role="alert">{error}</p>}
      <button className="es-primary" type="submit" disabled={busy}>{busy?(review?"Confirming…":"Checking…"):review?(practice?"Confirm rehearsal delay":"Confirm delay"):"Preview delay"}</button>
    </form>
  </WorkspacePanel>;
}
