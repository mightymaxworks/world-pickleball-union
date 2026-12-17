"use client";

import { useEffect, useRef, useState } from "react";
import WorkspacePanel from "./workspace-panel";

export type DelayChange={id:string;label:string;before:string;after:string;beforeCourt?:string;afterCourt?:string};
export type DelayReview={changes:DelayChange[];receipt:string;note?:string;
  option?:{minutes:number;court:string;firstTime:string;kind:"same-court"|"other-court"}};
export type DelayAlternative=DelayReview&{option:NonNullable<DelayReview["option"]>};
export type DelayResult<T>={value:T}|{error:string;stale?:boolean;alternatives?:DelayAlternative[]};

export default function CourtDelayPanel({court,time,scope,practice=false,canRelocate=false,compactReview=false,initialMinutes=15,preview,confirm,onClose}:{
  court:string;time:string;scope:string;practice?:boolean;canRelocate?:boolean;compactReview?:boolean;initialMinutes?:number;
  preview:(minutes:number,relocate:boolean)=>Promise<DelayResult<DelayReview>>;
  confirm:(minutes:number,review:DelayReview,relocate:boolean)=>Promise<DelayResult<undefined>>;
  onClose:()=>void;
}){
  const [minutes,setMinutes]=useState(initialMinutes);
  const [custom,setCustom]=useState(![5,10,15].includes(initialMinutes));
  const amountRef=useRef<HTMLInputElement>(null),reviewRef=useRef<HTMLDivElement>(null);
  const [review,setReview]=useState<DelayReview>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [alternatives,setAlternatives]=useState<DelayAlternative[]>();
  const [relocate,setRelocate]=useState(false);
  useEffect(()=>{if(custom&&!relocate)amountRef.current?.focus();},[custom,relocate]);
  useEffect(()=>{if(review)reviewRef.current?.focus();},[review]);
  return <WorkspacePanel title={relocate?"Move matches to another court":compactReview?court+" is running late":"Running late?"} className={compactReview?"manshi-board-modal":undefined} onClose={onClose} busy={busy}>
    <p className="es-delay-context"><strong>{court}</strong> · First affected match at <time>{time}</time></p>
    {!review&&<p>{relocate?"Find another court for this and later matches. The saved court hours stay the same.":scope}</p>}
    <form className="es-fields es-delay-form" aria-busy={busy} onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      setBusy(true);setError("");setAlternatives(undefined);
      try{
        if(!review){
          const result=await preview(relocate?0:minutes,relocate);
          if("error" in result){setError(result.error);setAlternatives(result.alternatives);}
          else setReview(result.value);
          return;
        }
        const result=await confirm(review.option?.minutes??minutes,review,relocate);
        if("error" in result){
          setError(result.error);
          if(result.stale)setReview(undefined);
        }else onClose();
      }catch{
        setError(review?"Couldn’t confirm the delay. Check the current schedule before trying again.":"Couldn’t preview the delay. Try again.");
        if(review)setReview(undefined);
      }finally{setBusy(false);}
    }}>
      {!review&&!relocate&&<fieldset className="es-delay-choices" disabled={busy}>
        <legend>How much time do you need?</legend>
        <div className="es-delay-presets">{[5,10,15].map(n=><button key={n} type="button" className="es-secondary"
          aria-pressed={!custom&&minutes===n} onClick={()=>{setCustom(false);setMinutes(n);setError("");setAlternatives(undefined);}}>{n} min</button>)}
          <button type="button" className="es-secondary" aria-pressed={custom} onClick={()=>{setCustom(true);setError("");setAlternatives(undefined);}}>Custom</button>
        </div>
        {custom&&<label>Delay in minutes<input ref={amountRef} required type="number" min={1} max={180} step={1} inputMode="numeric" value={Number.isNaN(minutes)?"":minutes}
          onChange={e=>{setMinutes(e.target.valueAsNumber);setError("");setAlternatives(undefined);}}/></label>}
      </fieldset>}
      {!review&&canRelocate&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>{
        setRelocate(!relocate);setError("");setAlternatives(undefined);
      }}>{relocate?"Back to delays":"Court unavailable? Move matches"}</button>}
      {review&&<div ref={reviewRef} className="es-court-change-review es-delay-review" role="region" aria-label="Matches that will move" tabIndex={0}>
        <p role="status"><strong>{review.changes.length} {review.changes.length===1?"match":"matches"} will move.</strong> Nothing has changed yet.</p>
        <p>Matches in play and completed matches stay where they are. {practice?"Applying this keeps the real event unchanged.":"The live schedule only changes after you confirm."}</p>
        {review.option&&<p><strong>{review.option.court} · First match at {review.option.firstTime}</strong> ({review.option.minutes===0?"same start time":review.option.minutes+" min later"})</p>}
        {review.note&&<p>{review.note}</p>}
        <ul>{review.changes.map(change=><li key={change.id}>
          <b>{change.label}</b><div className="es-delay-time-pair">
          <span className="es-delay-time">Before <time>{change.before}</time>{change.beforeCourt&&" · "+change.beforeCourt}</span><span aria-hidden="true">→</span>
          <span className="es-delay-time">After <time>{change.after}</time>{change.afterCourt&&" · "+change.afterCourt}</span></div>
        </li>)}</ul>
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setError("");setReview(undefined);}}>{relocate?"Back to court recovery":"Change delay"}</button>
      </div>}
      {error&&<p className="es-error" role="alert">{error}</p>}
      {alternatives&&<section aria-label="Checked alternatives">
        {alternatives.length?<><p><strong>Checked alternatives</strong> · Nothing has moved.</p>
          {alternatives.map(choice=><button key={choice.receipt} type="button" disabled={busy} className="es-secondary"
            onClick={()=>{setError("");setAlternatives(undefined);setReview(choice);}}>
            Review {choice.option.court} at {choice.option.firstTime} ({choice.option.minutes} min later)
          </button>)}</>:<p>No safe alternative was found in the checked times and courts. Choose a shorter delay or {compactReview?"open a later match and choose Delay from this match.":"move individual matches from the division."}</p>}
      </section>}
      <div className="es-delay-footer"><button className="es-primary" type="submit" disabled={busy}>{busy?(review?"Confirming…":"Checking…"):review?(practice?"Apply in rehearsal":compactReview&&review.option?.kind!=="other-court"?"Apply "+(review.option?.minutes??minutes)+"-minute delay":"Apply to live schedule"):relocate?"Find another court":"Preview delay"}</button></div>
    </form>
  </WorkspacePanel>;
}
