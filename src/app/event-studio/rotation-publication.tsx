"use client";
import {useState} from "react";
import {useStudioLocale} from "./studio-locale";
import {courtMessage} from "@/lib/waypoint/court-messages";
type View={status:"review";receipt:string;divisions:{id:string;name:string;matches:number;players:number}[]}|{status:"published";receipt:string;url:string}|{status:"invalid"|"conflict";reason:string};
export default function RotationPublication({event,division,revision,mixedPublic=false,onWithdraw}:{event:string;division:string;revision:number;mixedPublic?:boolean;onWithdraw?:()=>void}){
 const {locale}=useStudioLocale(),zh=locale==="zh-Hans";
 const [view,setView]=useState<View>(),[busy,setBusy]=useState(false),[error,setError]=useState(""),[confirmation,setConfirmation]=useState(false);
 async function getReview(){
   const r=await fetch("/api/event-studio/entries?"+new URLSearchParams({event,division,revision:String(revision),view:"rotation-publication"}),{cache:"no-store"});
   const data=await r.json();if(!r.ok)throw Error(data.error||"Could not review results.");return data as View;
 }
 async function review(){
   if(busy)return;setBusy(true);setError("");setConfirmation(false);
   try{setView(await getReview());
   }catch(e){setError(e instanceof Error?e.message:"Could not review results.");}finally{setBusy(false);}
 }
 async function change(withdraw:boolean){
   if(busy||!view||!("receipt" in view))return;setBusy(true);setError("");
   try{const r=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,division,eventRevision:revision,action:withdraw?"withdraw-rotation-results":"publish-rotation-results",receipt:view.receipt})});
     const data=await r.json();if(!r.ok)throw Error(data.error||"The result publication could not be changed.");
     // Reload the actual event after its visibility changes; do not pretend an
     // out-of-date editor state is still authoritative.
     if(mixedPublic){setConfirmation(false);setView(await getReview());}
     else if(withdraw&&onWithdraw)onWithdraw();else window.location.reload();
   }catch(e){setError(e instanceof Error?e.message:"The result publication could not be changed.");}finally{setBusy(false);}
 }
 return <section className="es-multi-panel" lang={locale} aria-label={zh?"轮转双打最终赛果":"Final rotation results"}>
   <h3>{zh?"最终赛果":"Final results"}</h3><p>{zh?(mixedPublic?"审核并发布本轮转双打组别的赛果。其他组别保持不变。":"公开赛果前，请审核所有已完成的轮转双打组别。"):mixedPublic?"Review and publish this rotation division. Other divisions stay as they are.":"Review all completed rotation divisions before making their sporting results public."}</p>
   <button className="es-secondary" type="button" disabled={busy} onClick={()=>void review()}>{busy?(zh?"正在检查…":"Checking…"):(zh?"审核发布":"Review publication")}</button>
   {error&&<p role="alert">{courtMessage(locale,error)}</p>}
   {view&&(view.status==="invalid"||view.status==="conflict")&&<p role="status">{courtMessage(locale,view.reason)}</p>}
   {view?.status==="review"&&<>
     <ul>{view.divisions.map(d=><li key={d.id}>{d.name} · {d.matches} {zh?"场比赛":"matches"} · {d.players} {zh?"名球员":"players"}</li>)}</ul>
     <label><input type="checkbox" checked={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.checked)}/> {zh?"我已核对最终比分，并获得公开球员姓名和赛果的许可。":"I have checked the final scores and have permission to publish the sporting names and results."}</label>
     <button className="es-primary" type="button" disabled={busy||!confirmation} onClick={()=>void change(false)}>{zh?"发布已核实赛果":"Publish verified results"}</button>
   </>}
   {view?.status==="published"&&<><p role="status">{zh?"已核实赛果已公开。":"Verified results are public."}</p><a className="es-secondary" href={view.url}>{zh?(mixedPublic?"查看组别赛果":"查看公开赛事"):mixedPublic?"View division results":"View public event"}</a>
     <label><input type="checkbox" checked={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.checked)}/> {zh?(mixedPublic?"更正前，仅撤下本组别赛果。":"更正前，撤下这些赛果。"):"Take "+(mixedPublic?"only this division’s":"these")+" results offline before making corrections."}</label>
     <button className="es-secondary" type="button" disabled={busy||!confirmation} onClick={()=>void change(true)}>{zh?"撤下已核实赛果":"Withdraw verified results"}</button></>}
 </section>;
}


