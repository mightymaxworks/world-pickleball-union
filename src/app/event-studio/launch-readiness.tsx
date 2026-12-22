"use client";
import {useCourtLocale} from "./court-locale";


import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { rehearsalLabels, rehearsalSteps, type Readiness, type RehearsalStep } from "@/lib/events/launch-readiness";
import type { Mode, PracticeProgress, View } from "@/lib/events/workspace";
import WorkspacePanel from "./workspace-panel";

const endpoint="/api/event-studio/run";
export default function LaunchReadiness({event,mode,view,busy,refresh,practice,openView,openPracticeMatch,startRehearsal,reviewLive,guided,onLaunched,secondary=false,onScoring,openRequest=0}:{
  event:string;mode:Mode;view:View;busy:boolean;refresh:string;practice?:PracticeProgress;
  openView:(view:View)=>void;openPracticeMatch:()=>boolean;startRehearsal:(target:View)=>void;reviewLive:()=>void;guided:boolean;onLaunched?:()=>void;secondary?:boolean;openRequest?:number;onScoring?:(value:{event:string;ready:boolean|null;refresh:string})=>void;
}){
  const {t,locale}=useCourtLocale();
  const [status,setStatus]=useState<Readiness|null>();
  const [problem,setProblem]=useState("");
  const [working,setWorking]=useState(false);
  const [review,setReview]=useState(false);
  const [confirmed,setConfirmed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [loaded,setLoaded]=useState("");
  const detailsRef=useRef<HTMLDetailsElement>(null),checklistRef=useRef<HTMLElement>(null);
  const handledRequest=useRef(0);
  // Keep the live checklist mounted if readiness changes its visual placement.
  // Only acknowledge the request after the actual DOM focus succeeds.
  useLayoutEffect(()=>{
    if(!openRequest||openRequest===handledRequest.current||mode!=="live"||!checklistRef.current)return;
    let frame=0,attempts=0;
    const focus=()=>{
      const target=checklistRef.current;
      if(!target?.isConnected)return;
      if(detailsRef.current)detailsRef.current.open=true;
      target.focus({preventScroll:true});
      if(document.activeElement===target){
        target.scrollIntoView({block:"nearest"});
        handledRequest.current=openRequest;
      }else if(++attempts<4)frame=requestAnimationFrame(focus);
    };
    focus();
    return ()=>cancelAnimationFrame(frame);
  },[openRequest,mode,status,secondary]);
  const active=mode==="rehearse"||mode==="live";
  useEffect(()=>{
    if(!active)return;
    const abort=new AbortController();
    fetch(endpoint+"?event="+event+"&view=launch",{signal:abort.signal,cache:"no-store"})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(body=>{if(!abort.signal.aborted){setStatus(body.readiness??null);setLoaded(refresh);}})
      .catch(()=>{if(!abort.signal.aborted)setProblem("Couldn’t load launch readiness. Try again.");});
    return ()=>abort.abort();
  },[active,mode,view,event,refresh,retry]);
  useEffect(()=>{
    if(mode!=="live"||!onScoring)return;
    if(loaded===refresh&&status)onScoring({event,refresh,ready:status.active||status.confirmed&&!status.blockers.length});
    else if(problem||status===null)onScoring({event,refresh,ready:null});
  },[event,loaded,mode,onScoring,problem,refresh,status]);
  if(!active||status?.active)return null;
  if(!status)return problem?<p role="alert">{t(problem)} <button type="button" className="es-secondary" onClick={()=>{setProblem("");setRetry(n=>n+1);}}>{t("Try again")}</button></p>:null;
  const incomplete=rehearsalSteps.filter(k=>!status.checks[k]);
  const fresh=loaded===refresh;
  const rehearsal=mode==="rehearse";
  const controlsDisabled=busy||working||!fresh;
  async function save(action:string,steps:RehearsalStep[]=[]){
    if(!status||controlsDisabled)return;
    setWorking(true);setProblem("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action,steps,basis:status.basis,launchBasis:status.launchBasis,confirmed:action==="confirm-launch"&&confirmed})});
      const body=await r.json();
      if(!r.ok){if(r.status===409)setRetry(n=>n+1);throw Error(body.error||"Couldn’t save. Try again.");}
      setStatus(body.readiness);
      if(action==="confirm-launch"){setReview(false);setConfirmed(false);onLaunched?.();}
    }catch(e){setProblem(e instanceof Error?e.message:"Couldn’t save. Try again.");}
    finally{setWorking(false);}
  }
  const next=incomplete[0];
  const target:View=next==="score"?"home":next??"home";
  const canRecord=!!practice&&(next==="score"?Boolean(practice.sampleScore):view===target||next==="draw"&&view==="groups");
  const label=next==="draw"?"Open practice draw":next==="courts"?"Open practice courts":"Open a practice match";
  function openNext(){
    setProblem("");
    if(next!=="score"){openView(target);return;}
    if(!openPracticeMatch())setProblem("No practice match is ready to score. Check the draw or choose another division.");
  }
  if(status.confirmed&&!status.blockers.length&&onScoring)return null;
  if(status.confirmed&&onLaunched&&view!=="home")return null;
  if(status.confirmed)return <p role="status" className="es-launch-ready"><strong>{t("Live play authorised.")}</strong> {t("No rehearsal scores were carried over.")}</p>;
  if(rehearsal&&!practice)return <p className="es-rehearsal-check-preview">
    <strong>{locale==="zh-Hans"?`已完成 ${3-incomplete.length}/3 项演练检查。`:`${3-incomplete.length} of 3 rehearsal checks complete.`}</strong>{" "}
    {next?<>{locale==="zh-Hans"?"设置完成后："+t(rehearsalLabels[next])+"。":"Next after setup: "+rehearsalLabels[next]+"."}</>:
      <>{t("You can go straight to review.")} <button type="button" className="es-secondary" onClick={reviewLive}>{t("Open Live readiness")}</button></>}
    {!guided&&next&&<> <a href="#es-rehearsal-setup">{t("Set up rehearsal")}</a></>}
  </p>;
  const checklist=<section ref={checklistRef} tabIndex={-1} className="es-launch-checklist" aria-label={rehearsal?t("Rehearsal checklist"):t("Live launch readiness")}>
    <header><div><h2>{rehearsal?t("Rehearsal checklist"):t("Before live play")}</h2>
      <p>{rehearsal?t("Private practice only. Complete the three checks to unlock Go Live review."):t("You can check in players and prepare the real draw and courts. Starting or scoring a real match requires Go Live confirmation.")}</p></div>
      <span aria-live="polite">{locale==="zh-Hans"?`已完成 ${3-incomplete.length}/3 项`:`${3-incomplete.length} of 3 complete`}</span></header>
    {rehearsal?<><ol>{rehearsalSteps.map(step=><li key={step}><span><strong>{t(rehearsalLabels[step])}</strong> · {status.checks[step]?t("Complete"):step===next?t("Up next"):t("Later")}</span>
      {step===next&&(canRecord?<div className="es-rehearsal-check-action">
        {step==="score"&&<p role="status">{t("Practice result:")} <strong>{practice?.sampleScore}</strong></p>}
        <button type="button" className="es-primary" disabled={controlsDisabled}
          onClick={()=>void save("save-rehearsal",[step])}>{t("Confirm")} {step==="score"?t("practice score"):step==="draw"?t("draw review"):t("court review")}</button>
      </div>:<button type="button" className="es-primary" disabled={controlsDisabled} onClick={openNext}>{t(label)}</button>)}</li>)}</ol>
      {!next&&<button type="button" className="es-primary" disabled={controlsDisabled} onClick={reviewLive}>{t("Open Live readiness")}</button>}</>:
      next?<button type="button" className="es-primary" onClick={()=>startRehearsal(target)}>{t("Continue rehearsal")}</button>:
        status.blockers.length?<ul>{status.blockers.map(blocker=>{
          const target:View=/publish/i.test(blocker)?"home":/check in/i.test(blocker)?"entries":/court|schedul|rest/i.test(blocker)?"courts":/draw|bracket/i.test(blocker)?"draw":"entries";
          return <li key={blocker}>{t(blocker)} <button type="button" className="es-secondary" onClick={()=>openView(target)}>
            {target==="courts"?t("Open Courts"):target==="draw"?t("Open Draw"):target==="home"?t("Open Overview"):t("Open Players")}
          </button></li>;
        })}</ul>:
        <button type="button" className="es-primary" disabled={controlsDisabled} onClick={()=>{setReview(true);setConfirmed(false);}}>{t("Review Go Live")}</button>}
    {problem&&<p className="es-error" role="alert">{t(problem)}</p>}
    {review&&<WorkspacePanel title={t("Go Live review")} onClose={()=>{if(!working){setReview(false);setConfirmed(false);}}} busy={working}>
      <p>{t("Rehearsal is complete and an opening match is scheduled. This authorises real match starts and scoring. It does not publish results, start a match, or copy any rehearsal data.")}</p>
      <label className="es-launch-confirm"><input type="checkbox" checked={confirmed} disabled={working} onChange={e=>setConfirmed(e.target.checked)}/> {t("I’m ready to allow live match play.")}</label>
      {(status.blockers.length>0||incomplete.length>0)&&<p>{t("Something changed. Resolve the items on the launch checklist before confirming.")}</p>}
      {problem&&<p className="es-error" role="alert">{t(problem)}</p>}
      <button className="es-primary" type="button" disabled={controlsDisabled||!confirmed||incomplete.length>0||status.blockers.length>0} onClick={()=>void save("confirm-launch")}>{t("Go Live")}</button>
    </WorkspacePanel>}
  </section>;
  return rehearsal?checklist:<details ref={detailsRef} className={secondary?"es-day-readiness":undefined} open={secondary?undefined:true}>
    <summary hidden={!secondary}>{t("Scoring checklist ·")} {locale==="zh-Hans"?`演练检查 ${3-incomplete.length}/3`:`${3-incomplete.length} of 3 rehearsal checks`}</summary>{checklist}</details>;
}

