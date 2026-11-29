import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MAX_PAIRS, MIN_PAIRS, parseOutcome, standings, type Match, type Outcome } from "@/lib/tournaments/round-robin";
import type { runWorkspace } from "@/lib/tournaments/service";
import type { EventRecord } from "@/lib/events/model";
import RunStandings from "./run-standings";

type Run=NonNullable<Awaited<ReturnType<typeof runWorkspace>>>;
type Choice={id:string;name:string;started:boolean;published:boolean};
const endpoint="/api/event-studio/run";
const describe=(m:Match)=>!m.outcome?"Not scored":m.outcome.kind==="score"?m.outcome.a+"–"+m.outcome.b:"Walkover to "+(m.outcome.winner==="a"?"pair A":"pair B");
type Send=(action:Record<string,unknown>,onSaved?:()=>void)=>void;

function CheckIn({run,send,busy}:{run:Run;send:Send;busy:boolean}) {
  const [ids,setIds]=useState(run.state.checkedIn.filter(id=>run.candidates.some(p=>p.id===id)));
  const dirty=JSON.stringify(ids)!==JSON.stringify(run.state.checkedIn);
  const ready=!dirty&&ids.length>=MIN_PAIRS&&ids.length<=MAX_PAIRS&&run.registrationClosed&&!run.activeOffers;
  return <section className="es-run-card">
    <div className="es-run-section-head"><div><p className="es-kicker">01 · Check-in</p><h2>Check in your pairs</h2></div>
      <span className="es-pill">{ids.length} of {run.candidates.length} selected</span></div>
    <p>Only confirmed pairs are listed. Select those who are present and save before locking the draw.</p>
    {!run.candidates.length?<p>No confirmed pairs yet.</p>:<fieldset className="es-choice-set" disabled={busy}>
      <legend>Confirmed pairs</legend><div className="es-choice-grid">{run.candidates.map(p=><label key={p.id}>
        <input type="checkbox" checked={ids.includes(p.id)} onChange={e=>setIds(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/>{p.label}
      </label>)}</div>
    </fieldset>}
    <div className="es-reg-actions">
      <button className="es-secondary" type="button" disabled={busy||!dirty} onClick={()=>send({action:"check-in",ids})}>Save check-in</button>
      <button className="es-primary" type="button" disabled={busy||!ready} onClick={()=>{
        if(window.confirm("Lock these "+ids.length+" pairs and generate the draw? You won’t be able to edit the roster in this pilot."))send({action:"lock"});
      }}>Lock roster and generate draw</button>
    </div>
    <p className="es-comp-help">{dirty?"Save your check-in changes first.":ids.length<MIN_PAIRS?"At least three checked-in pairs are needed.":
      !run.registrationClosed?"The roster can be locked after the entry deadline.":run.activeOffers?"Wait for active waitlist offers to be claimed or expire.":"The draw is a single round robin, with no ranking-based seeding."}</p>
  </section>;
}

function ScoreEditor({match,pairs,busy,onCancel,send}:{match:Match;pairs:string[];busy:boolean;onCancel:()=>void;send:Send}) {
  const previous=match.outcome;
  const [kind,setKind]=useState<"score"|"walkover">(previous?.kind??"score");
  const [a,setA]=useState(previous?.kind==="score"?String(previous.a):"");
  const [b,setB]=useState(previous?.kind==="score"?String(previous.b):"");
  const [winner,setWinner]=useState<"a"|"b"| "">(previous?.kind==="walkover"?previous.winner:"");
  const [reason,setReason]=useState("");
  const [error,setError]=useState("");
  function save(){
    const candidate:Outcome|{kind:"walkover";winner:""}=kind==="score"?{kind,a:a===""?NaN:Number(a),b:b===""?NaN:Number(b)}:{kind,winner};
    const outcome=parseOutcome(candidate);
    if(!outcome){setError("Enter a finished game to 11, win by two, or choose the walkover winner.");return;}
    if(previous&&!reason.trim()){setError("Add a reason for the correction.");return;}
    send({action:"score",match:match.id,outcome,reason});
  }
  return <form className="es-fields es-run-score" onSubmit={e=>{e.preventDefault();save();}}>
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <label>Outcome<select value={kind} onChange={e=>setKind(e.target.value==="walkover"?"walkover":"score")}><option value="score">Played game</option><option value="walkover">Walkover</option></select></label>
      {kind==="score"?<div className="es-comp-edit-row">
        <label>{pairs[match.a]}<input type="number" min={0} max={99} required value={a} onChange={e=>setA(e.target.value)}/></label>
        <label>{pairs[match.b]}<input type="number" min={0} max={99} required value={b} onChange={e=>setB(e.target.value)}/></label>
      </div>:<label>Winner<select required value={winner} onChange={e=>setWinner(e.target.value as "a"|"b"|"")}><option value="">Choose the winner</option><option value="a">{pairs[match.a]}</option><option value="b">{pairs[match.b]}</option></select></label>}
      {previous&&<label>Correction reason<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    </fieldset>
    {error&&<p className="es-error" role="alert">{error}</p>}
    <div className="es-reg-actions"><button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="es-primary" type="submit" disabled={busy}>{previous?"Save correction":"Save outcome"}</button></div>
  </form>;
}

function DrawWorkspace({run,busy,send}:{run:Run;busy:boolean;send:Send}) {
  const [courts,setCourts]=useState("Court 1, Court 2");
  const [start,setStart]=useState("09:00");
  const [minutes,setMinutes]=useState(20);
  const [editing,setEditing]=useState<string|null>(null);
  const [verified,setVerified]=useState(false);
  const [showCompleted,setShowCompleted]=useState(false);
  const matches=run.state.matches,pairs=run.state.pairs.map(p=>p.label);
  const complete=matches.filter(m=>m.outcome).length;
  const scheduled=matches.every(m=>m.time&&m.court);
  const correctionMode=run.publishedRevision!==null&&run.publishedRevision!==run.revision;
  const canPublish=complete===matches.length&&run.publishedRevision!==run.revision;
  const visible=matches.filter(m=>showCompleted||!m.outcome||m.id===editing);
  return <>
    <section className="es-run-card">
      <div className="es-run-section-head"><div><p className="es-kicker">02 · Schedule</p><h2>Assign courts</h2></div><span className="es-pill">{scheduled?"Scheduled":"Not scheduled"}</span></div>
      <p>{pairs.length} locked pairs · {matches.length} matches · {run.eventDate} · {run.timezone}</p>
      <p className="es-comp-help">Use court slots reserved for this division. The scheduler doesn’t check other divisions.</p>
      {!complete?<form className="es-fields" onSubmit={e=>{e.preventDefault();send({action:"schedule",start,minutes,courts:courts.split(",").map(s=>s.trim())});}}>
        <fieldset className="es-fields es-setup-fields" disabled={busy}>
          <label>Court names <small>Separate up to eight names with commas</small><input required value={courts} onChange={e=>setCourts(e.target.value)} maxLength={280}/></label>
          <div className="es-comp-edit-row">
            <label>First start time<input type="time" required value={start} onChange={e=>setStart(e.target.value)}/></label>
            <label>Minutes per match slot<input type="number" required min={5} max={120} value={Number.isNaN(minutes)?"":minutes} onChange={e=>setMinutes(e.target.valueAsNumber)}/></label>
          </div>
        </fieldset>
        <button className="es-primary" type="submit" disabled={busy}>{scheduled?"Regenerate court schedule":"Generate court schedule"}</button>
      </form>:<p className="es-comp-help">The court schedule is locked because scoring has started.</p>}
    </section>
    <section className="es-run-card">
      <div className="es-run-section-head"><div><p className="es-kicker">03 · Score</p><h2>Matches</h2></div><span className="es-pill">{complete} / {matches.length} recorded</span></div>
      <p>One game to 11, win by two. Record walkovers without a game score.</p>
      {!scheduled&&<p className="es-comp-help">Assign courts before recording outcomes.</p>}
      {complete>0&&<label className="es-run-toggle"><input type="checkbox" checked={showCompleted} onChange={e=>setShowCompleted(e.target.checked)}/>Show completed matches for review or correction</label>}
      {!visible.length&&<p>All matches have an outcome.</p>}
      <ul className="es-run-matches">{visible.map(m=><li key={m.id}>
        <div className="es-run-section-head"><div><p className="es-kicker">Round {m.round}{m.time?" · "+m.time+" · "+m.court:""}</p>
          <strong>A. {pairs[m.a]} <span className="es-run-versus">vs</span> B. {pairs[m.b]}</strong><p>{describe(m)}</p></div>
          {m.court&&<button className="es-secondary" type="button" disabled={busy} aria-expanded={editing===m.id}
            onClick={()=>setEditing(editing===m.id?null:m.id)}>{editing===m.id?"Close":m.outcome?"Correct":"Record outcome"}</button>}</div>
        {editing===m.id&&<ScoreEditor key={m.id+"-"+run.revision} match={m} pairs={pairs} busy={busy} send={command=>{setVerified(false);send(command,()=>setEditing(null));}} onCancel={()=>setEditing(null)}/>}
      </li>)}</ul>
    </section>
    <RunStandings rows={standings(pairs.length,matches)} pairs={pairs}/>
    <section className="es-run-card">
      <div><p className="es-kicker">04 · Verify &amp; publish</p><h2>{correctionMode?"Publish corrected results":"Publish results"}</h2></div>
      {run.publishedRevision!==null&&<Link href={"/events/"+run.slug+"/results/"+run.divisionId}>View the public result</Link>}
      {correctionMode&&<p>The last verified version stays public until you publish these corrections.</p>}
      {!canPublish?<p>{complete<matches.length?"Record every match outcome before publishing.":"This version is already public."}</p>:<>
        <p>This publishes participant display names, scores and standings. It does not award WPU ranking points.</p>
        <label className="es-run-toggle"><input type="checkbox" checked={verified} disabled={busy} onChange={e=>setVerified(e.target.checked)}/>I’ve checked all match outcomes and verified the standings.</label>
        <button className="es-primary" type="button" disabled={!verified||busy} onClick={()=>{setVerified(false);send({action:"publish",confirmed:true});}}>
          {correctionMode?"Publish corrected results":"Publish verified results"}</button>
      </>}
      {!!run.corrections.length&&<details><summary>Recent corrections</summary><ul>{run.corrections.map(c=><li key={c.revision}>Match {c.match} · {c.reason}</li>)}</ul></details>}
    </section>
  </>;
}

export default function RunTournament({event}:{event:EventRecord|null}) {
  const [divisions,setDivisions]=useState<Choice[]>();
  const [selected,setSelected]=useState("");
  const [loaded,setLoaded]=useState<{id:string;run:Run}>();
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const lock=useRef(false);
  const id=event?.id, published=event?.publishedRevision;
  useEffect(()=>{
    if(!id||published==null)return;
    const abort=new AbortController();
    fetch(endpoint+"?event="+encodeURIComponent(id),{signal:abort.signal}).then(async r=>{
      const data=await r.json();if(abort.signal.aborted)return;
      if(!r.ok){setError(data.error||"Couldn’t load divisions.");return;}
      setDivisions(data.divisions);setSelected(current=>current||data.divisions[0]?.id||"");
    }).catch(()=>{if(!abort.signal.aborted)setError("Couldn’t load divisions.");});
    return ()=>abort.abort();
  },[id,published,reload]);
  useEffect(()=>{
    if(!id||!selected)return;
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event:id,division:selected}),{signal:abort.signal}).then(async r=>{
      const data=await r.json();if(abort.signal.aborted)return;
      if(!r.ok){setError(data.error||"Couldn’t load the division.");return;}
      setLoaded({id:selected,run:data.run});
    }).catch(()=>{if(!abort.signal.aborted)setError("Couldn’t load the division.");});
    return ()=>abort.abort();
  },[id,selected,reload]);
  const run=loaded?.id===selected?loaded.run:undefined;
  async function send(command:Record<string,unknown>,onSaved?:()=>void){
    if(lock.current||!id||!run)return;
    lock.current=true;setBusy(true);setError("");setMessage("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...command,event:id,division:selected,revision:run.revision})});
      const data=await r.json();
      if(!r.ok){setError(data.error||"Couldn’t save the change.");return;}
      setLoaded({id:selected,run:data.run});
      setDivisions(values=>values?.map(d=>d.id===selected?{...d,started:true,published:data.run.publishedRevision!==null}:d));
      onSaved?.();
      setMessage(command.action==="publish"?"Verified results published.":"Tournament changes saved.");
    }catch{setError("Couldn’t confirm the change. Reload the division before trying again.");}
    finally{setBusy(false);lock.current=false;}
  }
  return <section className="es-comp es-run-workspace">
    <header className="es-reg-head"><p className="es-kicker">Event day</p><h1>Run tournament</h1><p>Check in pairs, schedule matches and publish results.</p></header>
    {error&&<p className="es-error" role="alert">{error}</p>}{message&&<p className="es-message" role="status">{message}</p>}
    {!id||published==null?<p>Publish the event and open registration for an eligible division first.</p>:
      !divisions&&!error?<p role="status">Loading divisions…</p>:
      !divisions?.length&&!error?<p>No eligible divisions yet. Open free standard doubles registration with Round robin selected and capacity for 3 to 16 pairs.</p>:
      <div className="es-run-card"><div className="es-run-section-head">
        {!!divisions?.length&&<label>Division<select value={selected} disabled={busy} onChange={e=>{setError("");setMessage("");setSelected(e.target.value);}}>
          {divisions.map(d=><option key={d.id} value={d.id}>{d.name}{d.published?" · Results published":d.started?" · In progress":""}</option>)}</select></label>}
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setError("");setMessage("");setLoaded(undefined);setReload(n=>n+1);}}>Reload division</button>
      </div></div>}
    {selected&&!run&&!error&&<p role="status">Loading division…</p>}
    {run&&(!run.state.pairs.length?<CheckIn key={selected+"-"+run.revision} run={run} send={(command,onSaved)=>void send(command,onSaved)} busy={busy}/>:
      <DrawWorkspace key={selected} run={run} send={(command,onSaved)=>void send(command,onSaved)} busy={busy}/>)}
  </section>;
}
