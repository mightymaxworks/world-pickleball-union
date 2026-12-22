"use client";
import {useState} from "react";
type View={status:"review";receipt:string;divisions:{id:string;name:string;matches:number;players:number}[]}|{status:"published";receipt:string;url:string}|{status:"invalid"|"conflict";reason:string};
export default function RotationPublication({event,division,revision,mixedPublic=false,onWithdraw}:{event:string;division:string;revision:number;mixedPublic?:boolean;onWithdraw?:()=>void}){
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
 return <section className="es-multi-panel" aria-label="Final rotation results">
   <h3>Final results</h3><p>{mixedPublic?"Review and publish this rotation division. Other divisions stay as they are.":"Review all completed rotation divisions before making their sporting results public."}</p>
   <button className="es-secondary" type="button" disabled={busy} onClick={()=>void review()}>{busy?"Checking…":"Review publication"}</button>
   {error&&<p role="alert">{error}</p>}
   {view&&(view.status==="invalid"||view.status==="conflict")&&<p role="status">{view.reason}</p>}
   {view?.status==="review"&&<>
     <ul>{view.divisions.map(d=><li key={d.id}>{d.name} · {d.matches} matches · {d.players} players</li>)}</ul>
     <label><input type="checkbox" checked={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.checked)}/> I have checked the final scores and have permission to publish the sporting names and results.</label>
     <button className="es-primary" type="button" disabled={busy||!confirmation} onClick={()=>void change(false)}>Publish verified results</button>
   </>}
   {view?.status==="published"&&<><p role="status">Verified results are public.</p><a className="es-secondary" href={view.url}>{mixedPublic?"View division results":"View public event"}</a>
     <label><input type="checkbox" checked={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.checked)}/> Take {mixedPublic?"only this division’s":"these"} results offline before making corrections.</label>
     <button className="es-secondary" type="button" disabled={busy||!confirmation} onClick={()=>void change(true)}>Withdraw verified results</button></>}
 </section>;
}

