"use client";
import {useCourtLocale} from "./court-locale";
import RotationScoring from "./rotation-scoring";
import {useState} from "react";
type Court={id:string;name:string};
type Confirmation={status:"saved";revision:number;receipt:string}|{status:"review";revision:number;receipt:string};
type Suggestion={revision?:number;canRelease?:boolean;confirmation?:Confirmation;status:string;reason?:string;courts?:Court[];courtIds?:string[];required?:number;bookings?:{fixture:string;date:string;court:string;start:number;minutes:number}[]};
const time=(n:number)=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
export default function RotationCourts({event,division,revision,onCourts,started=false,mixedPublic=false}:{event:string;division:string;revision:number;onCourts?:()=>void;started?:boolean;mixedPublic?:boolean}){
 const {t,locale,message}=useCourtLocale();
 const [data,setData]=useState<Suggestion>(),[selection,setSelection]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[confirm,setConfirm]=useState(false);
 async function suggest(courts?:string[]){
  if(busy)return;setBusy(true);setData(undefined);setError("");setConfirm(false);
  try{
   const query=new URLSearchParams({event,division,revision:String(revision),view:"rotation-courts"});
   courts?.forEach(c=>query.append("court",c));
   const response=await fetch("/api/event-studio/entries?"+query,{cache:"no-store"});
   const next=await response.json();if(!response.ok)throw Error(next.error||"Could not suggest court times.");
   setData(next);setSelection(next.courtIds??[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not suggest court times.");}finally{setBusy(false);}
 }
 async function save(){
  if(busy||data?.confirmation?.status!=="review"||!data.courtIds)return;
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"confirm-rotation-courts",event,division,eventRevision:revision,courtIds:data.courtIds,planRevision:data.confirmation.revision,receipt:data.confirmation.receipt})});
   const next=await response.json();if(!response.ok)throw Error(next.error||"Could not save the private court plan.");
   const query=new URLSearchParams({event,division,revision:String(revision),view:"rotation-courts"});
   data.courtIds.forEach(c=>query.append("court",c));
   const review=await fetch("/api/event-studio/entries?"+query,{cache:"no-store"});
   const current=await review.json();if(!review.ok)throw Error(current.error||"Refresh the saved court plan.");
   setData(current);setSelection(current.courtIds??[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not save the private court plan.");}finally{setBusy(false);}
 }
 async function reserveOrRelease(release:boolean){
  if(busy||!data||(!release&&data.confirmation?.status!=="saved"))return;
  setBusy(true);setError("");setConfirm(false);
  try{
   const payload=release?{action:"release-rotation-courts",activeRevision:data.revision}:
     {action:"activate-rotation-courts",courtIds:data.courtIds,planRevision:data.confirmation?.revision,receipt:data.confirmation?.receipt};
   const response=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,division,eventRevision:revision,...payload})});
   const next=await response.json();if(!response.ok)throw Error(next.error||"The reservation could not be updated.");
   if(release){setData(undefined);setSelection([]);}else{setData({status:"active",revision:next.revision,canRelease:true,bookings:data.bookings});setSelection([]);}
  }catch(e){setError(e instanceof Error?e.message:"The reservation could not be updated.");}finally{setBusy(false);}
 }
 const changed=JSON.stringify(selection)!==JSON.stringify(data?.courtIds??[]);
 return <section className="es-multi-panel" aria-label={t("Rotation court suggestion")}>
   <h3>{t("Suggest court times")}</h3><p>{t("Review available courts and times, then reserve them privately. Nothing is published.")}</p>
   {!data&&<button className="es-primary" type="button" disabled={busy} onClick={()=>void suggest()}>{t(busy?"Checking courts…":started?"Open scoring desk":"Suggest court times")}</button>}
   {error&&<p role="alert">{message(error)}</p>}
   {data?.reason&&<p role="status">{message(data.reason)}</p>}
   {data?.courts&&<><fieldset className="es-fields"><legend>{locale==="zh-Hans"?`选择 ${data.required} 片比赛场地`:`Choose ${data.required} venue courts`}</legend>
      {data.courts.map(c=><label key={c.id}><input type="checkbox" checked={selection.includes(c.id)} disabled={busy} onChange={e=>setSelection(previous=>e.target.checked?[...previous,c.id]:previous.filter(id=>id!==c.id))}/>{c.name}</label>)}
     </fieldset><button type="button" className="es-secondary" disabled={busy} onClick={()=>void suggest()}>{t("Refresh court choices")}</button><button className="es-secondary" type="button" disabled={busy||selection.length!==data.required} onClick={()=>void suggest(selection)}>{t("Check selected courts")}</button></>}
   {data?.status==="active"&&<><p role="status"><strong>{t("Courts reserved privately.")}</strong> {t(mixedPublic?"The programme is public; final rotation results are separate.":"The event is still unpublished.")} {t(data.canRelease?"Release these courts before changing rules, players or venue timing.":"Play has started. The reservations are locked.")}</p>
     {data.canRelease&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>void reserveOrRelease(true)}>{t("Release unstarted reservations")}</button>}
     <RotationScoring event={event} division={division} revision={revision} mixedPublic={mixedPublic} onMutation={activeRevision=>setData(current=>current?{...current,revision:activeRevision,canRelease:false}:current)}/></>}
   {data?.bookings&&!changed&&data.status!=="active"&&<><p role="status"><strong>{locale==="zh-Hans"?`已建议 ${data.bookings.length} 场比赛。`:`${data.bookings.length} matches suggested.`}</strong> {t("No court reservations have been made.")}</p>
     {data.confirmation?.status==="review"&&<button className="es-primary" type="button" disabled={busy} onClick={()=>void save()}>{t(busy?"Saving…":data.confirmation.revision?"Replace private court plan":"Save private court plan")}</button>}
     {data.confirmation?.status==="saved"&&<><p role="status"><strong>{t("Private court plan saved.")}</strong> {t("These times are not yet reserved.")}</p>
       {!confirm?<button className="es-primary" type="button" disabled={busy} onClick={()=>setConfirm(true)}>{t("Reserve courts privately")}</button>:
       <><p>{locale==="zh-Hans"?`预留全部 ${data.bookings.length} 场比赛的场地？解除预留前，不能更改赛事规则或此球员名单。`:`Reserve all ${data.bookings.length} matches? This prevents changes to event rules and this player list until you release the reservations.`} {t(mixedPublic?"The rotation results remain private until verified publication.":"The event stays private.")}</p>
       <button className="es-primary" type="button" disabled={busy} onClick={()=>void reserveOrRelease(false)}>{t("Confirm private reservations")}</button>
       <button className="es-secondary" type="button" disabled={busy} onClick={()=>setConfirm(false)}>{t("Cancel")}</button></>}</>}
     <ul className="es-multi-list">{data.bookings.map(b=><li key={b.fixture}><div><strong>{b.fixture} · {b.court}</strong><p>{b.date} · {time(b.start)}–{time(b.start+b.minutes)}</p></div></li>)}</ul></>}
   {onCourts&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>{if(data?.status!=="active"){setData(undefined);setSelection([]);setConfirm(false);setError("");}onCourts();}}>{t("Edit venue courts and timing")}</button>}
 </section>;
}


