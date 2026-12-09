"use client";

import {useEffect,useState} from "react";
import {beginChampionship,championshipCSV,commandChampionship,drillControl,slotTime,type Championship,type Drill,type Mode,type Step} from "@/lib/rehearsal/championship-drill";
import {clock,dayLabel} from "@/lib/rehearsal/schedule";
import {projection,resultsFor} from "@/lib/rehearsal/session";
import {CourtDelayReview,Outputs} from "./workspace-panels";

const sections=["Entries","Courts","Draw and scoring","Results"];
type Save={mode:Mode;steps:Step[]};
function restore(text:string|null,drill:Drill){
  if(!text)return null;
  const save=JSON.parse(text) as Save;
  if((save.mode!=="clean"&&save.mode!=="disrupted")||!Array.isArray(save.steps)||save.steps.length>24)return null;
  let state=beginChampionship(save.mode,drill);
  for(const step of save.steps){
    if(step!==state.step||step==="complete")return null;
    const next=commandChampionship(state,{type:step});
    if("error" in next)return null;
    state=next.value;
  }
  return {state,steps:save.steps};
}

function CourtContext({state}:{state:Championship}){
  const [day,setDay]=useState(0),[court,setCourt]=useState(1);
  const lab=state.lab!;
  const games=projection(lab);
  const shown=[...lab.schedule.slots.values()].filter(s=>s.day===day&&s.court===court).sort((a,b)=>a.start-b.start);
  return <details className="champ-card"><summary>View the full court schedule</summary>
    <div className="champ-pickers">
      <label>Day<select value={day} onChange={e=>setDay(Number(e.target.value))}>{lab.fixture.days.map((d,i)=><option key={d} value={i}>{dayLabel(d)}</option>)}</select></label>
      <label>Court<select value={court} onChange={e=>setCourt(Number(e.target.value))}>{lab.fixture.courts.map(c=><option key={c.id} value={c.id}>{c.name}{c.id===1&&state.drill==="championship"?" · Livestream":""}</option>)}</select></label>
    </div>
    <p className="champ-muted">{shown.length} slots on this court. Times belong to this rehearsal.</p>
    <ul className="champ-list">{shown.map(slot=>{
      const p=games.get(slot.game),game=lab.draw.byId.get(slot.game)!,d=lab.draw.divisions.find(d=>d.id===game.division)!;
      return <li key={slot.id}><strong>{clock(slot.start)} · {d.name}{game.team?" · Line "+(slot.line+1):""}</strong>
        <span>{p?p.a.name+" vs "+p.b.name:game.stage}</span>
        {lab.started?.has(slot.game)&&!lab.played.has(slot.game)&&<small>In play</small>}</li>;
    })}</ul>
  </details>;
}

export default function ChampionshipWorkspace({drill="championship"}:{drill?:Drill}){
  const matchDay=drill==="match-day";
  const key=matchDay?"wpu-match-day-cup-v1":"wpu-championship-rehearsal-v1";
  const [run,setRun]=useState<Championship>(),[steps,setSteps]=useState<Step[]>([]),[error,setError]=useState(""),[canSave,setCanSave]=useState(true);
  useEffect(()=>{
    const id=window.setTimeout(()=>{
      try{
        const saved=restore(localStorage.getItem(key),drill);
        if(saved){setRun(saved.state);setSteps(saved.steps);}
      }catch{setCanSave(false);}
    },0);
    return ()=>window.clearTimeout(id);
  },[key,drill]);
  function remember(value:Championship,nextSteps:Step[]){
    setRun(value);setSteps(nextSteps);setError("");
    try{localStorage.setItem(key,JSON.stringify({mode:value.mode,steps:nextSteps}));}
    catch{setCanSave(false);}
  }
  function start(mode:Mode){remember(beginChampionship(mode,drill),[]);}
  const control=run&&drillControl(run.step,drill);
  function advance(){
    if(!run||run.step==="complete")return;
    const result=commandChampionship(run,{type:run.step});
    if("error" in result){setError(result.error);return;}
    remember(result.value,[...steps,run.step]);
  }
  function exportResults(format:"csv"|"json"="csv"){
    if(!run?.published)return;
    const text=format==="csv"?championshipCSV(run.published):JSON.stringify({practiceOnly:true,edition:run.published,activity:run.log},null,2);
    const url=URL.createObjectURL(new Blob([text],{type:format==="csv"?"text/csv;charset=utf-8":"application/json"}));
    const a=document.createElement("a");a.href=url;a.download=(matchDay?"wpu-practice-match-day":"wpu-practice-championship")+"."+format;a.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="champ">
    <header className="champ-intro">
      <p className="es-kicker">Practice only · No sign-in</p>
      <h1>{matchDay?"Match Day Test Cup":"Hive Championship rehearsal"}</h1>
      <p>{matchDay?"Two days · Eight singles players · Eight doubles pairs · Two shared courts":"Two days · 120 fictional players · Five divisions · Seven shared courts"}</p>
      <p>{matchDay?"Run the guided practice on this device. Nothing is sent to Manshi Cup, real Passports or rankings.":"Run the championship by yourself. The practice roles change as you go. Nothing here changes real events, Passports or rankings."}</p>
    </header>
    {!canSave&&<p className="champ-muted" role="status">This browser may not keep your progress after you close the page.</p>}
    {!run&&matchDay?<section className="champ-card">
      <h2>Run match day</h2><p>Start with confirmed fictional entries, handle a court delay, then correct and republish a practice final.</p>
      <button type="button" className="es-primary" onClick={()=>start("disrupted")}>Start Match Day Test Cup</button>
    </section>:!run?<div className="champ-modes" aria-label="Choose a run">
      <section className="champ-card"><h2>Clean run</h2><p>Register, check in, schedule, score and publish the practice results.</p><button className="es-primary" onClick={()=>start("clean")}>Start clean run</button></section>
      <section className="champ-card"><h2>Disrupted run</h2><p>Handle a withdrawal, lineup rejection, court closure, score conflict and corrected results.</p><button className="es-primary" onClick={()=>start("disrupted")}>Start disrupted run</button></section>
    </div>:<>
      <nav className="champ-progress" aria-label="Championship progress"><ol>
        {sections.map((section,i)=><li key={section} aria-current={section===control!.section?"step":undefined}>
          <span>{i+1}</span> {section}
        </li>)}
      </ol></nav>
      <section className="champ-card champ-task" aria-label="Current task">
        <div className="champ-task-header">
          <span className="es-pill">{matchDay?"Match-day practice":run.mode==="clean"?"Clean run":"Disrupted run"}</span>
          <span className="champ-muted">Acting as {control!.role}</span>
        </div>
        <h2>{run.step==="complete"?(matchDay?"Match day complete":"Championship complete"):control!.section}</h2>
        <p>{control!.task}</p>
        {run.pending&&<p className="champ-note">Doubles entry pending. The partner hasn’t confirmed yet.</p>}
        {run.mode==="disrupted"&&run.step==="captain"&&<p className="champ-note">The first sheet places a women’s pair in Men’s Doubles 35+. The system checks it before accepting a replacement.</p>}
        {run.incident&&["prepareDelay","applyDelay"].includes(run.step)&&<p className="champ-note">
          Court {run.incident.slot.court} · {clock(run.incident.slot.start)} · In play. {matchDay?"15-minute overrun.":"Court 5 is closed for the rest of this day."}
        </p>}
        {run.step==="applyDelay"&&run.delay&&run.lab&&<CourtDelayReview state={run}/>}
        {run.step==="lockDraw"&&run.qualifiers&&<div className="champ-moves" aria-label="Qualification changes">
          <div><strong>Before correction</strong><ul>{run.qualifiers.before.map(row=><li key={row}>{row}</li>)}</ul></div>
          <div><strong>After correction</strong><ul>{run.qualifiers.after.map(row=><li key={row}>{row}</li>)}</ul></div>
        </div>}
        {run.pendingCorrection&&<p className="champ-note">Practice edition {run.published?.number} is still published. The corrected final is not visible in the published views yet.</p>}
        {error&&<p className="es-error" role="alert">{error}</p>}
        {run.step!=="complete"?<button type="button" className="es-primary" onClick={advance}>{control!.label}</button>:
          <div className="champ-pickers"><button type="button" className="es-primary" onClick={()=>exportResults()}>Export practice results</button>
          {matchDay?<button type="button" className="es-secondary" onClick={()=>exportResults("json")}>Export practice audit</button>:
          <button type="button" className="es-secondary" onClick={()=>start(run.mode==="clean"?"disrupted":"clean")}>Start {run.mode==="clean"?"disrupted":"clean"} run</button>}</div>}
        {run.log.at(-1)&&<p className="champ-feedback" role="status">{run.log.at(-1)}</p>}
      </section>
      {run.delay&&run.lab&&!["applyDelay","prepareDelay"].includes(run.step)&&<aside className="champ-card champ-player" aria-label="Affected player's schedule">
        <h2>Player’s revised booking</h2><p><strong>{run.delay.player.name}</strong> · {run.delay.player.move.label}</p>
        <p>{slotTime(run.lab,run.lab.schedule.slots.get(run.delay.player.move.id)??run.delay.player.move.after)}</p>
      </aside>}
      {run.published&&<Outputs publication={run.published}/>}
      {run.lab&&<><p className="champ-muted">{run.lab.schedule.slots.size} court slots · {resultsFor(run.lab).size} matches or team ties scored</p><CourtContext state={run}/></>}
      {!!run.log.length&&<details className="champ-card"><summary>See the rehearsal log</summary><ol className="champ-list">{run.log.map((item,i)=><li key={i}>{item}</li>)}</ol></details>}
      <details className="champ-card champ-reset"><summary>Reset rehearsal</summary><p>This clears the saved run on this device.</p>
        <button type="button" className="es-secondary" onClick={()=>{setRun(undefined);setSteps([]);setError("");try{localStorage.removeItem(key);}catch{setCanSave(false);}}}>Clear this run</button>
      </details>
    </>}
  </div>;
}
