import TimeSelect from "./time-select";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { parseOutcome, standings, type Match, type Outcome } from "@/lib/tournaments/round-robin";
import type { runWorkspace } from "@/lib/tournaments/service";
import type { EventRecord } from "@/lib/events/model";
import RunStandings from "./run-standings";
import LeagueTable from "./league-table";
import { WorkspaceNext, WorkspaceStatus } from "../workspace-ui/workspace";
import { formatClock, lastSlotEnd, liveKnockoutPreview, livePoolTables, poolName } from "@/lib/tournaments/live-pools";

type Run=NonNullable<Awaited<ReturnType<typeof runWorkspace>>>;
type Choice={id:string;name:string;started:boolean;published:boolean};
const endpoint="/api/event-studio/run";
const describe=(m:Match)=>!m.outcome?"Not scored":m.outcome.kind==="score"?m.outcome.a+"–"+m.outcome.b:"Walkover to "+(m.outcome.winner==="a"?"pair A":"pair B");
type Send=(action:Record<string,unknown>,onSaved?:()=>void)=>void;

function CheckIn({run,send,busy}:{run:Run;send:Send;busy:boolean}) {
  const [ids,setIds]=useState(run.state.checkedIn.filter(id=>run.candidates.some(p=>p.id===id)));
  const [advance,setAdvance]=useState<1|2>(2);
  const dirty=JSON.stringify(ids)!==JSON.stringify(run.state.checkedIn);
  const ready=!dirty&&ids.length>=run.minPairs&&ids.length<=run.maxPairs&&run.registrationClosed&&!run.activeOffers;
  return <section className="es-run-card">
    <div className="es-run-section-head"><div><p className="es-kicker">01 · Check-in</p><h2>Check in your pairs</h2></div>
      <span className="es-pill">{ids.length} of {run.candidates.length} selected</span></div>
    <p>Only confirmed pairs are listed. Select those who are present and save before locking the draw.</p>
    {!run.candidates.length?<p>No confirmed pairs yet.</p>:<fieldset className="es-choice-set" disabled={busy}>
      <legend>Confirmed pairs</legend><div className="es-choice-grid">{run.candidates.map(p=><label key={p.id}>
        <input type="checkbox" checked={ids.includes(p.id)} onChange={e=>setIds(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/>{p.label}
      </label>)}</div>
    </fieldset>}
    {run.poolFormat&&<label>Who advances?<select value={advance} onChange={e=>setAdvance(e.target.value==="1"?1:2)}><option value={2}>Top two per pool</option><option value={1}>Pool winners only</option></select></label>}
    <div className="es-reg-actions">
      <button className="es-secondary" type="button" disabled={busy||!dirty} onClick={()=>send({action:"check-in",ids})}>Save check-in</button>
      <button className="es-primary" type="button" disabled={busy||!ready} onClick={()=>{
        if(window.confirm("Lock these "+ids.length+" pairs and create the "+(run.poolFormat?"pools":"draw")+"? The roster can’t be edited afterwards."))send({action:"lock",...(run.poolFormat?{advance}:{})});
      }}>{run.poolFormat?"Lock roster and create pools":"Lock roster and generate draw"}</button>
    </div>
    <p className="es-comp-help">{dirty?"Save your check-in changes first.":ids.length<run.minPairs?"At least "+run.minPairs+" checked-in pairs are needed.":
      !run.registrationClosed?"The roster can be locked after the entry deadline.":run.activeOffers?"Wait for active waitlist offers to be claimed or expire.":run.poolFormat?"Pairs are placed in balanced pools. You can move them before scoring starts.":"The draw is a single round robin, with no ranking-based seeding."}</p>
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
  const first=useRef<HTMLInputElement>(null);
  useEffect(()=>{first.current?.focus({preventScroll:true});},[]);
  return <form className="es-fields es-run-score" onSubmit={e=>{e.preventDefault();save();}}>
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <label>Outcome<select value={kind} onChange={e=>setKind(e.target.value==="walkover"?"walkover":"score")}><option value="score">Played game</option><option value="walkover">Walkover</option></select></label>
      {kind==="score"?<div className="es-comp-edit-row">
        <label>{pairs[match.a]}<input ref={first} type="number" inputMode="numeric" min={0} max={99} required value={a} onChange={e=>setA(e.target.value)}/></label>
        <label>{pairs[match.b]}<input type="number" inputMode="numeric" min={0} max={99} required value={b} onChange={e=>setB(e.target.value)}/></label>
      </div>:<label>Winner<select required value={winner} onChange={e=>setWinner(e.target.value as "a"|"b"|"")}><option value="">Choose the winner</option><option value="a">{pairs[match.a]}</option><option value="b">{pairs[match.b]}</option></select></label>}
      {previous&&<label>Correction reason<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    </fieldset>
    {kind==="score"&&parseOutcome({kind,a:a===""?NaN:Number(a),b:b===""?NaN:Number(b)})&&
      <p role="status"><strong>{pairs[Number(a)>Number(b)?match.a:match.b]} win {Math.max(Number(a),Number(b))}–{Math.min(Number(a),Number(b))}.</strong> Saving updates the standings or knockout.</p>}
    {error&&<p className="es-error" role="alert">{error}</p>}
    <div className="es-reg-actions"><button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="es-primary" type="submit" disabled={busy}>{previous?"Save correction":"Save score"}</button></div>
  </form>;
}

function DrawWorkspace({run,busy,send}:{run:Run;busy:boolean;send:Send}) {
  const [view,setView]=useState<"matches"|"pools"|"knockout"|"results">("matches");
  const [pool,setPool]=useState(0);
  const [editing,setEditing]=useState<string|null>(null);
  const [move,setMove]=useState<{pair:number;from:number}|null>(null);
  const [review,setReview]=useState(false);
  const [verified,setVerified]=useState(false);
  const [showCompleted,setShowCompleted]=useState(false);
  const matches=run.state.matches,pairs=run.state.pairs.map(p=>p.label),pools=run.state.pools;
  const tabs: (readonly ["matches"|"pools"|"knockout"|"results",string])[]=[["matches","Matches"],["pools",pools?"Pools":"Standings"],
    ...(pools?[["knockout","Knockout"] as const]:[]),["results","Results"]];
  const poolMatches=matches.filter(m=>m.stage!=="knockout");
  const knockout=matches.filter(m=>m.stage==="knockout");
  const complete=matches.filter(m=>m.outcome).length;
  const scheduled=poolMatches.every(m=>m.time&&m.court);
  const correctionMode=run.publishedRevision!==null&&run.publishedRevision!==run.revision;
  const canPublish=complete===matches.length&&(!pools||!!pools.knockout)&&run.publishedRevision!==run.revision;
  const tables=livePoolTables(run.state),table=tables[pool]??tables[0];
  const preview=view==="knockout"?liveKnockoutPreview(run.state):pools?.knockout;
  const allPoolDone=!!pools&&tables.every(t=>t.complete);
  const readyMatch=matches.find(m=>m.court&&!m.outcome&&m.a>=0&&m.b>=0);
  const currentMatch=matches.find(m=>m.id===editing);
  const visible=matches.filter(m=>m.a>=0&&m.b>=0&&(showCompleted||!m.outcome||m.id===editing));
  const result=knockout.at(-1);
  function openScore(id:string){setView("matches");setEditing(id);}
  function score(m:Match){
    return <ScoreEditor key={m.id+"-"+run.revision} match={m} pairs={pairs} busy={busy} send={command=>{setVerified(false);send(command,()=>{
      setEditing(null);
      if(pools&&!pools.knockout&&poolMatches.filter(x=>!x.outcome).length===1){setView("knockout");setReview(true);}
    });}} onCancel={()=>setEditing(null)}/>;
  }
  return <>
    <nav className="es-studio-sections" aria-label="Live division views">{tabs.map(([key,label])=><button type="button" className="es-section-tab" key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}</nav>
    {view==="matches"&&<>
      {currentMatch?<section className="es-run-card" aria-labelledby="es-score-heading"><h2 id="es-score-heading">{currentMatch.outcome?"Correct a score":"Enter score"}</h2>
        <p>{currentMatch.pool===undefined?(currentMatch.stage==="knockout"?"Knockout":"Round robin"):poolName(currentMatch.pool)} · {currentMatch.time} · {currentMatch.court}</p>{score(currentMatch)}</section>:
      <WorkspaceNext title={readyMatch?"Next score":allPoolDone&&!pools?.knockout?"Pool play complete":canPublish?"Results ready":scheduled?"Today’s matches":"Assign courts first"}
        detail={readyMatch?pairs[readyMatch.a]+" vs "+pairs[readyMatch.b]+" · "+readyMatch.time+" · "+readyMatch.court:
          allPoolDone&&!pools?.knockout?"Review who advances, then confirm the knockout draw.":canPublish?"Review the recorded scores before making results public.":scheduled?complete+" of "+matches.length+" scores recorded.":"Choose a start time and courts for this division."}
        action={readyMatch?<button className="es-primary" onClick={()=>openScore(readyMatch.id)}>Enter score</button>:allPoolDone&&!pools?.knockout?<button className="es-primary" onClick={()=>{setView("knockout");setReview(true);}}>Review qualifiers</button>:
          canPublish?<button className="es-primary" onClick={()=>setView("results")}>Review results</button>:undefined}/>}
      {!complete&&<section className="es-run-card"><h2>{pools?"Schedule pool matches":"Assign courts"}</h2>
        <RunSchedule key="pool" busy={busy} scheduled={scheduled} send={send}/></section>}
      {!currentMatch&&<section className="es-run-card"><div className="es-run-section-head"><h2>Match list</h2><WorkspaceStatus>{complete} of {matches.length} recorded</WorkspaceStatus></div>
        {pools?.knockout&&knockout.some(m=>!m.court)&&<p>Schedule the knockout in the Knockout tab before scoring.</p>}
        {complete>0&&<label className="es-run-toggle"><input type="checkbox" checked={showCompleted} onChange={e=>setShowCompleted(e.target.checked)}/>Show completed matches</label>}
        {!visible.length&&<p>No matches to show in this view.</p>}
        <ul className="es-run-matches">{visible.map(m=><li key={m.id}><div className="es-run-section-head"><div>
          <p className="es-kicker">{m.pool!==undefined?poolName(m.pool):m.stage==="knockout"?"Knockout":"Round robin"} · Round {m.round}{m.time?" · "+m.time+" · "+m.court:""}</p>
          <strong>{pairs[m.a]} vs {pairs[m.b]}</strong><p>{describe(m)}</p></div>
          {m.court&&(!m.outcome||m.stage==="knockout"||!pools?.knockout)&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>openScore(m.id)}>{m.outcome?"Correct score":"Enter score"}</button>}
        </div></li>)}</ul>
      </section>}
    </>}
    {view==="pools"&&(pools&&table?<section className="es-run-card">
      <div className="es-run-section-head"><h2>Pool standings</h2><label>Choose a pool<select value={pool} onChange={e=>{setPool(Number(e.target.value));setMove(null);}}>
        {tables.map((t,i)=><option value={i} key={i}>{t.name} · {t.played} of {t.total} played</option>)}</select></label></div>
      <p>{table.played} of {table.total} matches complete · {table.advances===1?"Pool winner advances":"Top "+table.advances+" advance"}</p>
      <LeagueTable rows={table.rows} title={table.name+" standings"} scoring={run.state.scoring} complete={table.complete}
        advances={new Set(table.rows.slice(0,table.advances).map(r=>r.entry.id))}
        action={!complete?row=><button className="es-secondary" aria-label={"Move "+row.entry.name} onClick={()=>setMove({pair:row.entry.pair,from:pool})}>Move</button>:undefined}/>
      {!complete&&move&&<MoveLivePair key={move.pair} run={run} pair={move.pair} from={move.from} busy={busy} onCancel={()=>setMove(null)} send={send}/>}
      {allPoolDone&&<button className="es-primary" onClick={()=>{setView("knockout");setReview(true);}}>{pools.knockout?"View official knockout":"Review qualifiers"}</button>}
      <details><summary>Scoring and tie-breaks</summary><p>Matches won or league points come first. Use head-to-head for a two-way tie. For a larger tie, compare wins and then point difference in matches between the tied pairs, capped at 10 per match. If still tied, use a recorded draw. Walkovers count without invented score points.</p></details>
    </section>:<RunStandings rows={standings(pairs.length,matches,run.state.scoring)} pairs={pairs} scoring={run.state.scoring}/>)}
    {view==="knockout"&&pools&&<section className="es-run-card"><h2>Knockout draw</h2>
      {!allPoolDone?<p>Finish pool play to confirm the qualifiers. {poolMatches.filter(m=>!m.outcome).length} pool matches still need scores.</p>:!preview?
        <p role="alert">No protected draw could be created for these pools. No knockout has been locked.</p>:<>
        <WorkspaceStatus tone={pools.knockout?"ready":"attention"}>{pools.knockout?"Official draw":"Preview only"}</WorkspaceStatus>
        <p>{Object.keys(preview.entries).length} qualifiers · {preview.seats.length} places · {preview.seats.filter(x=>!x).length} byes</p>
        <details open={review||undefined}><summary>Who advances</summary><ul className="es-run-matches">{tables.map((t,i)=><li key={t.name}><strong>{poolName(i)}</strong><p>{t.rows.slice(0,t.advances).map(r=>r.entry.name).join(" · ")}</p></li>)}</ul></details>
        <details><summary>View opening draw</summary><ul className="es-run-matches">{Array.from({length:preview.seats.length/2},(_,i)=>{
          const [a,b]=preview.seats.slice(i*2,i*2+2);return <li key={i}>{a&&b?pairs[preview.entries[a]]+" vs "+pairs[preview.entries[b]]:a||b?pairs[preview.entries[(a??b)!]]+" · Bye":"No match"}</li>;
        })}</ul></details>
        {!pools.knockout?<div className="es-reg-actions">
          {!review?<button className="es-primary" onClick={()=>setReview(true)}>Review qualifiers</button>:<button className="es-primary" disabled={busy} onClick={()=>{
            if(window.confirm("Confirm these qualifiers and lock the official draw? Pool scores can no longer be changed here."))send({action:"lock-knockout",confirmed:true},()=>setReview(false));
          }}>Confirm and lock draw</button>}
        </div>:<>
          {!knockout.some(m=>m.outcome)&&<RunSchedule key="knockout" busy={busy} scheduled={knockout.every(m=>m.time&&m.court)} send={send} stage="knockout"
            initial={Math.max(0,lastSlotEnd(poolMatches,pools.minutes??20))}/>}
          <ul className="es-run-matches">{knockout.map(m=><li key={m.id}><strong>{m.a<0?"Earlier match winner":pairs[m.a]} vs {m.b<0?"Earlier match winner":pairs[m.b]}</strong>
            <p>Round {m.round}{m.time?" · "+m.time+" · "+m.court:""} · {describe(m)}</p>
            {m.a>=0&&m.b>=0&&m.court&&<button className="es-secondary" onClick={()=>openScore(m.id)}>{m.outcome?"Review score":"Enter score"}</button>}</li>)}</ul>
        </>}
      </>}
    </section>}
    {view==="results"&&<section className="es-run-card">
      <h2>{correctionMode?"Review corrected results":"Review final results"}</h2>
      {run.publishedRevision!==null&&<Link href={"/events/"+run.slug+"/results/"+run.divisionId}>View public results</Link>}
      {correctionMode&&<p>The last verified version stays public until you publish these corrections.</p>}
      {result?.outcome&&<p>Final · {pairs[result.a]} vs {pairs[result.b]} · {describe(result)}</p>}
      {!canPublish?<p>{complete<matches.length||pools&&!pools.knockout?"Finish the competition and record all scores before publishing.":"This version is already public."}</p>:<>
        <p>Publishing shares display names, scores and standings. It does not award WPU ranking points.</p>
        <label className="es-run-toggle"><input type="checkbox" checked={verified} disabled={busy} onChange={e=>setVerified(e.target.checked)}/>I’ve checked the match outcomes and standings.</label>
        <button className="es-primary" type="button" disabled={!verified||busy} onClick={()=>{setVerified(false);send({action:"publish",confirmed:true});}}>
          {correctionMode?"Publish corrected results":"Publish verified results"}</button>
      </>}
      {!!run.corrections.length&&<details><summary>Recent corrections</summary><ul>{run.corrections.map(c=><li key={c.revision}>Match {c.match} · {c.reason}</li>)}</ul></details>}
    </section>}
  </>;
}

function RunSchedule({busy,scheduled,send,stage,initial=540}:{busy:boolean;scheduled:boolean;send:Send;stage?:"knockout";initial?:number}){
  const [courts,setCourts]=useState("Court 1, Court 2");
  const [start,setStart]=useState(initial<1440?formatClock(initial):"23:55");
  const [minutes,setMinutes]=useState(20);
  return <form className="es-fields es-run-timing" onSubmit={e=>{e.preventDefault();send({action:"schedule",stage,start,minutes,courts:courts.split(",").map(s=>s.trim())});}}>
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <label>Court names <small>Separate up to eight names with commas</small><input required value={courts} onChange={e=>setCourts(e.target.value)} maxLength={280}/></label>
      <div className="es-comp-edit-row"><label>First start time<TimeSelect required value={start} onChange={setStart}/></label>
        <label>Minutes per match slot<input type="number" required min={5} max={120} value={Number.isNaN(minutes)?"":minutes} onChange={e=>setMinutes(e.target.valueAsNumber)}/></label></div>
    </fieldset><p className="es-comp-help">Use courts reserved for this division. This single-day live schedule doesn’t check other divisions.</p>
    <button className="es-primary" type="submit" disabled={busy}>{scheduled?"Update court schedule":stage?"Schedule knockout":"Generate court schedule"}</button>
  </form>;
}

function MoveLivePair({run,pair,from,busy,onCancel,send}:{run:Run;pair:number;from:number;busy:boolean;onCancel:()=>void;send:Send}){
  const groups=run.state.pools!.groups;
  const [to,setTo]=useState(from===0?1:0);
  const [swap,setSwap]=useState("");
  const clears=run.state.matches.some(m=>m.court);
  const invalid=!swap&&(groups[from].length<=2||groups[to].length>=16);
  return <form className="es-fields es-run-card" onSubmit={e=>{
    e.preventDefault();
    if(!clears||window.confirm("Changing these pools clears the court schedule for this division. Continue?"))
      send({action:"move-pool",from,to,pair,...(swap?{swap:Number(swap)}:{}),confirmed:clears},onCancel);
  }}>
    <h3>Move {run.state.pairs[pair].label}</h3>
    <label>Destination<select value={to} onChange={e=>{setTo(Number(e.target.value));setSwap("");}}>{groups.map((_,i)=>i!==from&&<option key={i} value={i}>{poolName(i)}</option>)}</select></label>
    <label>Swap with<select value={swap} onChange={e=>setSwap(e.target.value)}><option value="">Move without swapping</option>{groups[to].map(i=><option value={i} key={i}>{run.state.pairs[i].label}</option>)}</select></label>
    <p>{invalid?"Choose a swap to keep the pools within their size limits.":swap?"Both pools keep the same number of pairs.":"The pools will have "+(groups[from].length-1)+" and "+(groups[to].length+1)+" pairs."}</p>
    {clears&&<p>You’ll need to generate court times again.</p>}
    <div className="es-reg-actions"><button type="submit" className="es-primary" disabled={busy||invalid}>{swap?"Swap pairs":"Move pair"}</button><button type="button" className="es-secondary" onClick={onCancel}>Cancel</button></div>
  </form>;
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
      setMessage(command.action==="publish"?"Verified results published.":command.action==="score"?"Score saved. Standings or the draw have been updated.":command.action==="lock-knockout"?"Knockout draw locked. Schedule the knockout to start play.":"Tournament changes saved.");
    }catch{setError("Couldn’t confirm the change. Reload the division before trying again.");}
    finally{setBusy(false);lock.current=false;}
  }
  return <section className="es-comp es-run-workspace">
    <header className="es-reg-head"><p className="es-kicker">Event day</p><h1>Live desk</h1><p>Check in pairs, schedule matches, score play and publish verified results.</p></header>
    {error&&<p className="es-error" role="alert">{error}</p>}{message&&<p className="es-message" role="status">{message}</p>}
    {!id||published==null?<p>Publish the event and open registration for an eligible division first.</p>:
      !divisions&&!error?<p role="status">Loading divisions…</p>:
      !divisions?.length&&!error?<p>No eligible divisions yet. Open registration for standard doubles using Round robin (free, 3–16 pairs) or Pools, then knockout (4–64 pairs).</p>:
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
