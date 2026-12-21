"use client";

import { useRef, useState, type FormEvent } from "react";
import { displayDate } from "@/lib/events/model";
import { MAX_COURT_BATCH } from "@/lib/tournaments/court-board";
import type { EventCourtMove, EventCourtReview } from "@/lib/tournaments/event-court-plan";
import type { eventScheduleBoard } from "@/lib/tournaments/service";
import WorkspacePanel from "./workspace-panel";

type Board=Awaited<ReturnType<typeof eventScheduleBoard>>;
const where=(slot:{date:string;time:string;court:string})=>displayDate(slot.date)+" · "+slot.time+" · "+slot.court;

export default function EventCourtRehearsal({event,board,close,applied,initialDay,initialCourt}:{initialDay?:string;initialCourt?:string;event:string;board:Board;close:()=>void;applied:(count:number)=>void}){
  const [moves,setMoves]=useState<EventCourtMove[]>([]);
  const [selected,setSelected]=useState("");
  const [review,setReview]=useState<EventCourtReview>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const takingAction=useRef(false);
  const draft=moves.find(m=>m.id===selected);
  const match=board.matches.find(m=>m.id===selected);
  const moveable=board.matches.filter(m=>m.movable);
  const [day,setDay]=useState(initialDay??"");
  const date=board.windows.some(w=>w.date===day)?day:board.windows.find(w=>w.date===board.days[0])?.date??board.windows[0]?.date??"";
  const available=board.courts.filter(c=>board.windows.some(w=>w.date===date&&w.court===c.id));
  function choose(id:string){
    const before=board.matches.find(m=>m.id===id);
    const saved=moves.find(m=>m.id===id);
    setSelected(id);setDay(saved?.date??before?.day??initialDay??"");setError("");
  }
  function stage(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!match||busy)return;
    const data=new FormData(e.currentTarget);
    const m={id:match.id,date,time:String(data.get("time")??""),courtId:String(data.get("court")??"")};
    if(!board.windows.some(w=>w.court===m.courtId&&w.date===date))return setError("Choose an open court for that day.");
    const same=m.date===match.day&&m.courtId===match.courtId&&m.time===match.time;
    if(!same&&moves.length>=MAX_COURT_BATCH&&!draft)return setError("Review up to "+MAX_COURT_BATCH+" bookings at a time.");
    setMoves(prev=>[...prev.filter(p=>p.id!==m.id),...(same?[]:[m])]);setSelected("");setError("");
  }
  async function send(confirm=false){
    if(takingAction.current||!moves.length||!board.basis||confirm&&!review)return;
    takingAction.current=true;setBusy(true);setError("");
    try{
      const response=await fetch("/api/event-studio/run",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:"event-court-plan",moves,basis:board.basis,
          ...(confirm?{confirmed:true,receipt:review?.receipt}:{preview:true})})});
      const data=await response.json();
      if(!response.ok){
        setError(data.error??"Could not check the court plan.");
        if(response.status===409)setReview(undefined);
        return;
      }
      if(confirm)applied(data.applied);
      else setReview(data.preview);
    }catch{setError(confirm?"Couldn’t confirm the save. Reopen Live courts to check what was applied.":"Couldn’t check the changes. Try reviewing again.");}
    finally{takingAction.current=false;setBusy(false);}
  }
  function exit(){if(!busy&&(!moves.length||window.confirm("Discard these private court changes?")))close();}
  return <WorkspacePanel title={review?"Review changes in Live":"Rehearse the live schedule"} onClose={exit} busy={busy}>
    {review?<p>Confirming saves all reviewed bookings together. It does not publish results.</p>:
      <p>Try changes across event days and divisions using the current live fixtures. Started, scored and locked matches are read-only. Nothing changes in Live until you review and apply.</p>}
    {error&&<p role="alert" className="es-error">{error}</p>}
    {review?<div className="es-court-change-review">
      <ul>{review.changes.map(m=><li key={m.id}>
        <strong>{m.divisionName} · {m.title}</strong>
        <span>Before · {m.before?where(m.before):"Not assigned"}</span>
        <span>After · {where(m.after)} · {m.minutes} min</span>
      </li>)}</ul>
      <div className="es-reg-actions">
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>{setReview(undefined);setError("");}}>Back to private changes</button>
        <button type="button" className="es-primary" disabled={busy} onClick={()=>void send(true)}>{busy?"Applying…":"Apply to Live ("+review.changes.length+")"}</button>
      </div>
    </div>:<>
      <label>Match to move or assign<select value={selected} onChange={e=>choose(e.target.value)} disabled={busy}>
        <option value="">Choose an upcoming match</option>
        {moveable.map(m=><option key={m.id} value={m.id}>{m.divisionName} · {m.title} · {m.time??"Not assigned"}</option>)}
      </select></label>
      {match&&<form className="es-fields" key={match.id} onSubmit={stage}>
        <label>Booking day<select value={date} onChange={e=>setDay(e.target.value)} required>
          {board.days.filter(d=>board.windows.some(w=>w.date===d)).map(d=><option key={d} value={d}>{displayDate(d)}</option>)}
        </select></label>
        <label>Court<select aria-label="Court" name="court" key={date} defaultValue={draft?.courtId??match.courtId??(available.some(c=>c.id===initialCourt)?initialCourt:"")} required>
          <option value="">Choose a court</option>
          {available.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>New start time<input name="time" type="time" defaultValue={draft?.time??match.time??""} required/></label>
        <button type="submit" className="es-secondary" disabled={busy}>Save in rehearsal</button>
      </form>}
      {moves.length>0&&<div className="es-court-change-review"><h3>Private changes ({moves.length})</h3>
        <ul>{moves.map(m=>{
          const before=board.matches.find(s=>s.id===m.id);
          return <li key={m.id}><strong>{before?.divisionName} · {before?.title}</strong>
            <span>{where({...m,court:board.courts.find(c=>c.id===m.courtId)?.name??""})}</span>
            <div className="es-reg-actions"><button className="es-back" type="button" disabled={busy} onClick={()=>choose(m.id)}>Edit</button>
              <button className="es-back" type="button" disabled={busy} onClick={()=>{setMoves(moves.filter(s=>s.id!==m.id));if(selected===m.id)setSelected("");setError("");}}>Remove</button></div>
          </li>;
        })}</ul></div>}
      <button type="button" className="es-primary" disabled={busy||!moves.length} onClick={()=>void send()}>{busy?"Checking…":"Review changes in Live"}</button>
    </>}
  </WorkspacePanel>;
}

