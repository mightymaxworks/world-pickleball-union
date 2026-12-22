
import {useTeamLocale} from "./team-locale";
import { useEffect, useRef, useState } from "react";
import type { LiveView } from "@/lib/events/workspace";
import type { CloseoutDivision, EventCloseout } from "@/lib/tournaments/event-closeout";

const endpoint="/api/event-studio/run";
const title={blocked:"Not ready to close",ready:"Ready for sign-off",closed:"Event signed off","needs-review":"Needs review"};
function action(d:CloseoutDivision):{label:string;view?:LiveView}{
  if(d.teamPilot){
    const label=d.block==="setup"?"Save the team setup in Prepare.":d.block==="roster"?"Check in the teams and lock the draw.":
      d.block==="scores"?"Finish and verify the team ties.":d.block==="publish"?"Publish the verified team results.":
      d.block==="correction"?"Verify the correction and republish the team results.":"Verified revision "+d.verifiedRevision;
    return {label,view:"knockout"};
  }
  switch(d.block){
    case "unsupported":return {label:"This format is outside the closeout pilot."};
    case "setup":return {label:"Set up entries in Prepare → Players."};
    case "roster":return {label:"Check in players and lock the roster.",view:"players"};
    case "scores":return {label:d.total?[
      d.missingCourts===1?"1 match needs a court":d.missingCourts?d.missingCourts+" matches need courts":"",
      d.missingScores===1?"1 score missing":d.missingScores?d.missingScores+" scores missing":"",
    ].filter(Boolean).join(" · "):"No matches recorded yet.",view:"courts"};
    case "draw":return {label:"Lock the knockout draw.",view:"knockout"};
    case "publish":return {label:"Publish verified results.",view:"results"};
    case "correction":return {label:"Review and publish the latest changes.",view:"results"};
    default:return {label:"Verified revision "+d.verifiedRevision,view:"results"};
  }
}

export default function EventCloseoutPanel({event,refreshKey,timezone,draftDivisionIds,reviewProgramme,canOpen,openDivision}:{event:string;refreshKey:string;timezone:string;
  draftDivisionIds:readonly string[];reviewProgramme?:()=>void;
  canOpen:(division:string)=>boolean;openDivision:(division:string,view:LiveView)=>void}){
  const {t:tr,locale,game:localGame,message:localMessage}=useTeamLocale();
  const [data,setData]=useState<EventCloseout>();
  const [refresh,setRefresh]=useState(0);
  const [confirmed,setConfirmed]=useState<string>();
  const [reviewing,setReviewing]=useState<string>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event,view:"event-closeout"}),{signal:controller.signal,cache:"no-store"}).then(async r=>{
      const body=await r.json();
      if(controller.signal.aborted)return;
      if(!r.ok){setData(undefined);setError(body.error??"Couldn’t check event closeout.");return;}
      setData(body.closeout);
    }).catch(()=>{if(!controller.signal.aborted){setData(undefined);setError("Couldn’t check event closeout. Refresh to try again.");}});
    return ()=>controller.abort();
  },[event,refreshKey,refresh]);
  async function sign(basis:string){
    if(lock.current||confirmed!==basis)return;
    lock.current=true;setBusy(true);setError("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"sign-event-closeout",event,basis,confirmed:true})});
      const body=await r.json();
      if(!r.ok){setConfirmed(undefined);setReviewing(undefined);setError(body.error??"Couldn’t sign off the event.");setRefresh(n=>n+1);return;}
      setData(body.closeout);setConfirmed(undefined);setReviewing(undefined);
    }catch{setConfirmed(undefined);setReviewing(undefined);setError("Couldn’t confirm sign-off. Check the latest status before trying again.");setRefresh(n=>n+1);}
    finally{lock.current=false;setBusy(false);}
  }
  const removedFromDraft=data?.divisions.filter(division=>!draftDivisionIds.includes(division.id))??[];
  return <section className="es-run-card es-event-closeout" aria-label={tr("Event closeout")}>
    <div className="es-run-section-head"><div><h2>{tr("Event closeout")}</h2><p>{tr("This signs off the published results for the whole event. It doesn’t publish scores or award ranking points.")}</p></div>
      <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setError("");setConfirmed(undefined);setReviewing(undefined);setRefresh(n=>n+1);}}>{tr("Refresh status")}</button></div>
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    {!data&&!error&&<p role="status">{tr("Checking division results…")}</p>}
    {data&&<>
      <p role="status"><strong>{tr(title[data.status])}</strong>{data.divisions.length>0&&(locale==="zh-Hans"?` · ${data.divisions.filter(d=>!d.block).length} / ${data.divisions.length} 个组别就绪`:" · "+data.divisions.filter(d=>!d.block).length+" of "+data.divisions.length+" divisions ready")}</p>
      {data.status==="needs-review"&&<p>{tr("The published programme or results changed after sign-off. Review the current verified divisions and sign off again once they’re all ready.")}</p>}
      {data.eventBlock==="empty"&&<p>{tr("No competition divisions have been published for this event.")}</p>}
      {data.eventBlock==="unpublished"&&<p>{tr("Publish the event programme before signing off results.")}</p>}
      {!!removedFromDraft.length&&<div className="es-fields" aria-label={tr("Division removals pending publication")}>
        <p>{tr("Closeout follows the published programme. Review and publish your programme changes to apply eligible division removals.")}</p>
        {reviewProgramme&&<button className="es-secondary" type="button" disabled={busy} onClick={reviewProgramme}>{tr("Review programme changes")}</button>}
      </div>}
      {!!data.divisions.length&&<ul className="es-event-closeout-divisions">{data.divisions.map(d=>{
        const removed=removedFromDraft.some(division=>division.id===d.id);
        const next=removed?{label:"Removed from draft · Still published",view:undefined}:action(d),view=next.view;
        return <li key={d.id}><div><strong>{d.name}</strong><span>{localMessage(next.label)}</span></div>
          {view&&(d.teamPilot||canOpen(d.id))&&<button className="es-secondary" type="button" aria-label={"Open "+d.name+" "+(view==="knockout"?"draw":view)} onClick={()=>openDivision(d.id,view)}>{tr("Open")} {view==="knockout"?tr("draw"):locale==="zh-Hans"?({players:"球员",courts:"场地",results:"赛果"} as Record<string,string>)[view]??view:view}</button>}
        </li>;
      })}</ul>}
      {data.receipt&&<details><summary>{data.status==="closed"?tr("Sign-off receipt"):tr("Previous sign-off receipt")} · {data.receipt.edition}</summary>
        <p>{tr("Signed")} <time dateTime={data.receipt.signedAt}>{new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":undefined,{dateStyle:"medium",timeStyle:"short",timeZone:timezone}).format(new Date(data.receipt.signedAt))}</time> ({timezone}).</p>
        {data.status==="closed"&&<a className="es-secondary" href={endpoint+"?"+new URLSearchParams({event,view:"event-closeout",receipt:String(data.receipt.edition)})}>{tr("Download signed receipt")}</a>}
        <ul>{data.receipt.divisions.map(d=><li key={d.id}>{d.name} {tr("· Verified revision")} {d.verifiedRevision}</li>)}</ul>
      </details>}
      {data.basis&&(reviewing!==data.basis?
        <button className="es-primary" type="button" onClick={()=>setReviewing(data.basis!)}>{tr("Review sign-off")}</button>:
        <div className="es-event-closeout-review">
          <label className="es-run-toggle"><input type="checkbox" checked={confirmed===data.basis} disabled={busy} onChange={e=>setConfirmed(e.target.checked?data.basis!:undefined)}/>{tr("I’ve checked the verified results for every division.")}</label>
          <button className="es-primary" type="button" disabled={busy||confirmed!==data.basis} onClick={()=>void sign(data.basis!)}>{busy?tr("Signing off…"):tr("Sign off event")}</button>
        </div>)}
    </>}
  </section>;
}

