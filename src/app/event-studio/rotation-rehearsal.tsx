"use client";
import {useState} from "react";
import {changeRotationRun,rotationRunStandings,type RotationFixture,type RotationRun} from "@/lib/tournaments/rotation-run";
import {createRotationPractice,simulateRotationPractice,type RotationPracticeConfig} from "@/lib/tournaments/rotation-rehearsal";
import type {Outcome} from "@/lib/tournaments/round-robin";
import {useRehearsalLocale} from "./rehearsal-locale";
import {rotationScoreCopy} from "./rotation-score-copy";
import ScoreEditor from "./score-editor";
import WorkspacePanel from "./workspace-panel";
export default function RotationRehearsal({config,close}:{config:RotationPracticeConfig;close:()=>void}){
 const {locale,t,message}=useRehearsalLocale(),zh=locale==="zh-Hans",copy=rotationScoreCopy[locale];
 const [result,setResult]=useState<{status:"ready";run:RotationRun}|{status:"invalid"|"conflict"|"infeasible"|"search-exhausted";reason:string}>(()=>createRotationPractice(config));
 const [round,setRound]=useState(1),[editing,setEditing]=useState<string>(),[error,setError]=useState("");
 const run=result.status==="ready"?result.run:undefined;
 const standings=run?rotationRunStandings(run):undefined;
 const selected=run?.rounds.find(r=>r.number===round);
 const name=(id:string)=>(zh?"演练球员 ":"Practice player ")+id;
 const pair=(side:string[])=>side.map(name).join(" & ");
 const previous=(m:RotationFixture):Outcome|undefined=>m.games?(run?.scoring.bestOf===1?{kind:"score",a:m.games[0][0],b:m.games[0][1]}:{kind:"series",games:m.games}):undefined;
 function save(m:RotationFixture,outcome:Outcome,reason:string){
  if(!run)return;
  const next=changeRotationRun(run,run.revision,m.status==="complete"?{action:"correct",fixture:m.id,outcome,reason}:{action:"score",fixture:m.id,outcome});
  if(next.status!=="ready"){setError(message(next.reason));return;}
  setResult(next);setEditing(undefined);setError("");
 }
 function simulate(){
  if(!run)return;
  const next=simulateRotationPractice(run,run.rounds.reduce((n,r)=>n+r.matches.length,0)>96?round:undefined);
  if(next.status!=="ready"){setError(message(next.reason));return;}
  setResult(next);setEditing(undefined);setError("");
 }
 const complete=standings?.status==="ready"&&standings.scoredMatches===standings.totalMatches;
 const large=!!run&&run.rounds.reduce((n,r)=>n+r.matches.length,0)>96;
 return <WorkspacePanel title={zh?"轮换双打演练":"Rotation rehearsal"} onClose={close}>
   <p role="status"><strong>{zh?"仅演练 · 不会更改正式赛果":"Practice only · no live results changed"}</strong></p>
   <p>{zh?"使用虚拟球员和相同的计分、排名规则。演练不等待实际休息时间；正式记分台仍执行休息和场地冲突检查。关闭后演练数据即丢弃。":"Use fictional players and the same scoring and standings rules. Practice does not wait for real rest time; the live desk still enforces rest and court conflicts. Closing discards the practice copy."}</p>
   {result.status!=="ready"&&<p role="alert">{message(result.reason)}</p>}
   {error&&<p role="alert">{error}</p>}
   {run&&selected&&standings?.status==="ready"&&<>
     <p role="status"><strong>{standings.scoredMatches}/{standings.totalMatches} {copy.completed}</strong>{complete&&<span> · {zh?"演练已完成":"Rehearsal complete"}</span>}</p>
     <div className="es-reg-actions">
       <button type="button" className="es-primary" disabled={complete||!!editing||large&&selected.matches.every(m=>m.status==="complete")} onClick={simulate}>{large?(zh?"模拟当前轮次":"Simulate this round"):(zh?"模拟所有剩余比赛":"Simulate remaining matches")}</button>
       <button type="button" className="es-secondary" onClick={()=>{setResult(createRotationPractice(config));setEditing(undefined);setRound(1);setError("");}}>{zh?"重新开始演练":"Restart rehearsal"}</button>
     </div>
     <label>{copy.round}<select value={round} onChange={e=>{setRound(Number(e.target.value));setEditing(undefined);setError("");}}>
       {run.rounds.map(r=><option key={r.number} value={r.number}>{copy.round} {r.number} ({r.matches.filter(m=>m.status==="complete").length}/{r.matches.length})</option>)}
     </select></label>
     {selected.matches.map(m=><article key={m.id} className="es-multi-panel" aria-label={m.id}>
       <p><strong>{m.id} · {t("Court")} {m.court}</strong> · {copy[m.status]}</p>
       <p>{pair(m.sideA)} <strong>{t("vs")}</strong> {pair(m.sideB)}</p>
       {m.games&&<p><strong>{m.games.map(g=>g.join("–")).join(" · ")}</strong></p>}
       {editing===m.id?<ScoreEditor names={[pair(m.sideA),pair(m.sideB)]} previous={previous(m)} format={run.scoring.bestOf}
         gameRules={{...run.scoring.settings,start:[0,0]}} reportOnly busy={false} onCancel={()=>setEditing(undefined)} onSave={(value,reason)=>save(m,value,reason)}/>:
         <button className="es-secondary" type="button" onClick={()=>{setEditing(m.id);setError("");}}>{m.status==="complete"?copy.correct:copy.enter}</button>}
     </article>)}
     <h3>{copy.standings}</h3>
     <ol className="es-multi-list">{standings.standings.map(p=><li key={p.player}><div><strong>{p.rank??"–"} · {name(p.player)}</strong><p>{copy.played}: {p.played} · {copy.wins}: {p.wins} · {copy.losses}: {p.losses} · {copy.difference}: {p.pointDifference}</p></div></li>)}</ol>
   </>}
 </WorkspacePanel>;
}
