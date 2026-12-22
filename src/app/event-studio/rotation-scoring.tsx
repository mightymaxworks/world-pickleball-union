"use client";
import {useEffect,useState} from "react";
import type {ReservedRotationDesk} from "@/lib/tournaments/rotation-score-desk";
import type {RotationTieBreak} from "@/lib/tournaments/rotation-standings";
import {useStudioLocale} from "./studio-locale";
import {courtMessage} from "@/lib/waypoint/court-messages";
import RotationRehearsal from "./rotation-rehearsal";
import type {RotationPracticeConfig} from "@/lib/tournaments/rotation-rehearsal";
import {rotationScoreCopy} from "./rotation-score-copy";
type Match=ReservedRotationDesk["rounds"][number]["matches"][number];
type Game=[string,string];
const time=(n:number)=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");

export default function RotationScoring({event,division,revision,onMutation,mixedPublic=false}:{event:string;division:string;revision:number;onMutation:(activeRevision:number)=>void;mixedPublic?:boolean}){
 const {locale}=useStudioLocale();
 const t=rotationScoreCopy[locale];
 const [response,setResponse]=useState<{key:string;desk?:ReservedRotationDesk;error?:string}>(),[actionError,setError]=useState(""),[busy,setBusy]=useState(false);
 const [practice,setPractice]=useState<RotationPracticeConfig>();
 const [round,setRound]=useState(1),[edit,setEdit]=useState<string>(),[games,setGames]=useState<Game[]>([["",""]]),[reason,setReason]=useState(""),[refresh,setRefresh]=useState(0);
 const key=JSON.stringify([event,division,revision,refresh,locale]);
 const loading=response?.key!==key,desk=loading?undefined:response?.desk,error=actionError||(loading?"":response?.error);
 useEffect(()=>{
   const controller=new AbortController();
   const query=new URLSearchParams({event,division,revision:String(revision),view:"rotation-scoring"});
   void fetch("/api/event-studio/entries?"+query,{cache:"no-store",signal:controller.signal}).then(async r=>{
     const next=await r.json();if(!r.ok||next.status!=="ready")throw Error(next.error|| (next.status==="unreserved"?t.unreserved:t.error));
     if(!controller.signal.aborted)setResponse({key,desk:next});
   }).catch(e=>{if(!controller.signal.aborted)setResponse({key,error:e instanceof Error?e.message:t.error});});
   return ()=>controller.abort();
 },[event,division,revision,key,t]);
 function open(m:Match){setEdit(m.id);setGames(m.games?.map<Game>(g=>[String(g[0]),String(g[1])])??[["",""]]);setReason("");setError("");}
 async function submit(m:Match,start=false){
   if(!desk||busy||loading)return;
   let command:Record<string,unknown>={action:"start",fixture:m.id};
   if(!start){
     if(games.some(g=>g.some(v=>!/^\d{1,3}$/.test(v)))){setError(t.invalid);return;}
     const score=games.map(g=>g.map(Number));
     const outcome=desk.scoring.bestOf===1?{kind:"score",a:score[0][0],b:score[0][1]}:{kind:"series",games:score};
     command={action:m.status==="complete"?"correct":"score",fixture:m.id,outcome,...(m.status==="complete"?{reason}:{})};
   }
   setBusy(true);setError("");
   try{
     const response=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"rotation-score",event,division,eventRevision:revision,runRevision:desk.runRevision,allocationRevision:desk.allocationRevision,command})});
     const next=await response.json();if(!response.ok)throw Error(next.error||t.error);
     onMutation(next.allocationRevision);setEdit(undefined);setRefresh(v=>v+1);
   }catch(e){setError(e instanceof Error?e.message:t.error);}finally{setBusy(false);}
 }
 const selected=desk?.rounds.find(r=>r.number===round);
 const rule=(r:RotationTieBreak)=>r==="wins"?t.wins:r==="win-rate"?t.winRate:r==="point-difference"?t.difference:r==="points-for"?t.pointsFor:r==="point-difference-per-match"?t.difference+" · "+t.perMatch:t.pointsFor+" · "+t.perMatch;
 return <section className="es-multi-panel" lang={locale} aria-label={t.heading}>
   <h3>{t.heading}</h3><p>{mixedPublic?(locale==="zh-Hans"?"内部记录比分。赛事页面已公开，轮转双打赛果必须单独审核发布，不计入官方排名积分。":"Record scores privately. The programme is public; verified rotation results are published separately and award no official ranking points."):t.intro}</p>
   {loading&&<p role="status">{t.loading}</p>}
   {error&&<><p role="alert">{courtMessage(locale,error)}</p><button className="es-secondary" type="button" disabled={busy} onClick={()=>{setEdit(undefined);setError("");setRefresh(v=>v+1);}}>{t.retry}</button></>}
   {desk&&selected&&<>
     <button className="es-secondary" type="button" onClick={()=>setPractice({playerCount:desk.standings.length,courts:Math.max(...desk.rounds.map(r=>r.matches.length)),rounds:desk.rounds.length,scoring:desk.scoring,tieBreaks:desk.tieBreaks})}>{locale==="zh-Hans"?"演练轮换双打":"Rehearse rotation"}</button>
     <p role="status"><strong>{desk.scoredMatches}/{desk.totalMatches} {t.completed}</strong></p>
     {desk.scoredMatches===desk.totalMatches&&<p>{t.finish}</p>}
     <p>{desk.scoring.settings.mode==="rally"?t.rally:t.sideOut} · {t.bestOf} {desk.scoring.bestOf} · {t.to} {desk.scoring.settings.target} · {t.margin} {desk.scoring.settings.margin}{desk.scoring.settings.cap? " · "+t.cap+" "+desk.scoring.settings.cap:""}</p>
     <label>{t.round} <select style={{minHeight:44,maxWidth:"100%"}} value={round} disabled={busy||loading} onChange={e=>{setRound(Number(e.target.value));setEdit(undefined);setError("");}}>{desk.rounds.map(r=><option key={r.number} value={r.number}>{t.round} {r.number} ({r.matches.filter(m=>m.status==="complete").length}/{r.matches.length})</option>)}</select></label>
     {selected.resting.length>0&&<p>{t.resting}: {selected.resting.join(", ")}</p>}
     {selected.matches.map(m=><article key={m.id} className="es-multi-panel" aria-label={m.id}>
       <p><strong>{m.id} · {m.court}</strong> · {time(m.start)} · {t[m.status]}</p>
       <p style={{overflowWrap:"anywhere"}}>{m.sideA.join(" & ")} <strong>{locale==="zh-Hans"?"对阵":"vs"}</strong> {m.sideB.join(" & ")}</p>
       {m.games&&<p><strong>{m.games.map(g=>g.join("–")).join(" · ")}</strong></p>}
       {edit!==m.id?<div className="es-participant-actions">
         {m.status==="planned"&&<button className="es-secondary" type="button" disabled={busy||loading} onClick={()=>void submit(m,true)}>{t.start}</button>}
         <button className="es-primary" type="button" disabled={busy||loading} onClick={()=>open(m)}>{m.status==="complete"?t.correct:t.enter}</button>
       </div>:<form className="es-fields" onSubmit={e=>{e.preventDefault();void submit(m);}}>
         {games.map((game,i)=><fieldset key={i} className="es-fields"><legend>{t.game} {i+1}</legend>
           <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:12}}>
           {game.map((value,side)=><label key={side} style={{minWidth:0,overflowWrap:"anywhere"}}>{(side===0?m.sideA:m.sideB).join(" & ")}<input style={{width:"100%",minWidth:0,minHeight:44}} aria-label={t.game+" "+(i+1)+" "+t.side+" "+(side===0?"A":"B")} inputMode="numeric" type="text" pattern="[0-9]{1,3}" maxLength={3} required value={value} disabled={busy||loading} onChange={e=>setGames(old=>old.map<Game>((g,j)=>j===i?(side===0?[e.target.value,g[1]]:[g[0],e.target.value]):g))}/></label>)}
           </div></fieldset>)}
         {games.length<desk.scoring.bestOf&&<button className="es-secondary" type="button" disabled={busy||loading} onClick={()=>setGames(g=>[...g,["",""]])}>{t.add}</button>}
         {games.length>1&&<button className="es-secondary" type="button" disabled={busy||loading} onClick={()=>setGames(g=>g.slice(0,-1))}>{t.remove}</button>}
         {m.status==="complete"&&<label>{t.reason}<textarea required maxLength={200} value={reason} placeholder={t.reasonHint} disabled={busy||loading} onChange={e=>setReason(e.target.value)}/></label>}
         <button className="es-primary" type="submit" disabled={busy||loading}>{busy?t.saving:t.save}</button>
         <button className="es-secondary" type="button" disabled={busy||loading} onClick={()=>setEdit(undefined)}>{t.cancel}</button>
       </form>}
     </article>)}
     <h4>{t.standings}</h4><p>{t.rules}: {desk.tieBreaks.map(rule).join(" → ")}</p>
     <ol className="es-multi-list" style={{listStyle:"none",padding:0}}>{desk.standings.map((p,i)=><li key={i}><div style={{minWidth:0,overflowWrap:"anywhere"}}><strong>{p.rank??"–"} · {p.name}</strong><p>{t.played}: {p.played} · {t.wins}: {p.wins} · {t.losses}: {p.losses} · {t.winRate}: {p.played?new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:1}).format(p.wins/p.played):"–"} · {t.pointsFor}: {p.pointsFor} · {t.difference}: {p.pointDifference>0?"+":""}{p.pointDifference}</p></div></li>)}</ol>
   </>}
   {practice&&<RotationRehearsal config={practice} close={()=>setPractice(undefined)}/>}
 </section>;
}


