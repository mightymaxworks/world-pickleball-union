import { useState } from "react";
import { courtMinutes, type CourtChange, type CourtEdit } from "@/lib/tournaments/court-board";
import type { Match, RunState } from "@/lib/tournaments/round-robin";

type Check=(edit:CourtEdit)=>Promise<{changes:CourtChange[]}|{error:string}>;
export default function MatchCourtEditor({match,state,busy,check,apply,practice=false,extraCourts=[]}:{match:Match;state:RunState;busy:boolean;check:Check;apply:(edit:CourtEdit)=>void;practice?:boolean;extraCourts?:string[]}){
  const [court,setCourt]=useState(match.court??"");
  const [time,setTime]=useState(match.time??"");
  const known=courtMinutes(state,match),[minutes,setMinutes]=useState("20");
  const [shift,setShift]=useState(false),[checking,setChecking]=useState(false);
  const [review,setReview]=useState<{edit:CourtEdit;changes:CourtChange[]}>();
  const [error,setError]=useState("");
  const courts=[...new Set([...extraCourts,...state.matches.flatMap(m=>m.court?[m.court]:[])])].sort();
  const canShift=!!match.court&&court.trim().toLowerCase()===match.court.toLowerCase()&&!!match.time&&time>match.time;
  const label=(a:number,b:number)=>(state.pairs[a]?.label??"Earlier match winner")+" vs "+(state.pairs[b]?.label??"Earlier match winner");
  return <form className="es-fields es-match-court-editor" onSubmit={async e=>{
    e.preventDefault();
    if(review){apply(review.edit);return;}
    const edit={match:match.id,court,time,...(known?{}:{minutes:Number(minutes)}),shiftLater:canShift&&shift};
    setChecking(true);setError("");
    try{
      const result=await check(edit);
      if("error" in result)setError(result.error);
      else setReview({edit,changes:result.changes});
    }catch{setError("Couldn’t check the court change. Try again.");}
    finally{setChecking(false);}
  }}>
    <p><strong>{label(match.a,match.b)}</strong></p>
    {!review?<fieldset className="es-fields es-setup-fields" disabled={checking||busy}>
      <label>Court<input required maxLength={30} list="es-live-court-names" value={court} onChange={e=>setCourt(e.target.value)} placeholder="e.g. Court 1"/></label>
      <datalist id="es-live-court-names">{courts.map(name=><option key={name} value={name}/>)}</datalist>
      <label>Start time<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>
      {!known&&<label>Minutes per match slot<input type="number" min={5} max={120} required value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>}
      {canShift&&<label className="es-run-toggle"><input type="checkbox" checked={shift} onChange={e=>setShift(e.target.checked)}/>Also delay the following matches on this court</label>}
    </fieldset>:<div className="es-court-change-review" role="region" aria-label="Matches that will move">
      <p><strong>{review.changes.length===1?"One match will change":review.changes.length+" matches will change"}</strong> {practice?"in this private copy.":"in the live schedule."}</p>
      <ul>{review.changes.map(change=><li key={change.id}><b>{label(change.a,change.b)}</b><span>{change.before?(change.before.date?change.before.date+" · ":"")+change.before.time+" · "+change.before.court:"Not assigned"} → {change.after.date&&change.after.date+" · "}{change.after.time} · {change.after.court}</span></li>)}</ul>
      <button className="es-secondary" type="button" disabled={busy} onClick={()=>setReview(undefined)}>Edit time or court</button>
    </div>}
    {error&&<p className="es-error" role="alert">{error}</p>}
    <button className="es-primary" type="submit" disabled={busy||checking}>{review?(practice?"Move in rehearsal":"Save court change"):checking?"Checking…":"Check court change"}</button>
  </form>;
}
