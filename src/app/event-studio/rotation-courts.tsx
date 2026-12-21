"use client";
import {useState} from "react";
type Court={id:string;name:string};
type Confirmation={status:"saved";revision:number}|{status:"review";revision:number;receipt:string};
type Suggestion={confirmation?:Confirmation;status:string;reason?:string;courts?:Court[];courtIds?:string[];required?:number;bookings?:{fixture:string;date:string;court:string;start:number;minutes:number}[]};
const time=(n:number)=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
export default function RotationCourts({event,division,revision,onCourts}:{event:string;division:string;revision:number;onCourts?:()=>void}){
 const [data,setData]=useState<Suggestion>(),[selection,setSelection]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function suggest(courts?:string[]){
  if(busy)return;setBusy(true);setData(undefined);setError("");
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
   setData({...data,confirmation:{status:"saved",revision:next.revision}});
  }catch(e){setError(e instanceof Error?e.message:"Could not save the private court plan.");}finally{setBusy(false);}
 }
 const changed=JSON.stringify(selection)!==JSON.stringify(data?.courtIds??[]);
 return <section className="es-multi-panel" aria-label="Rotation court suggestion">
   <h3>Suggest court times</h3><p>Find available venue courts and times around other matches. This is a private recommendation, not a booking.</p>
   {!data&&<button className="es-primary" type="button" disabled={busy} onClick={()=>void suggest()}>{busy?"Checking courts…":"Suggest court times"}</button>}
   {error&&<p role="alert">{error}</p>}
   {data?.reason&&<p role="status">{data.reason}</p>}
   {data?.courts&&<><fieldset className="es-fields"><legend>Choose {data.required} venue courts</legend>
      {data.courts.map(c=><label key={c.id}><input type="checkbox" checked={selection.includes(c.id)} disabled={busy} onChange={e=>setSelection(previous=>e.target.checked?[...previous,c.id]:previous.filter(id=>id!==c.id))}/>{c.name}</label>)}
     </fieldset><button className="es-secondary" type="button" disabled={busy||selection.length!==data.required} onClick={()=>void suggest(selection)}>Check selected courts</button></>}
   {data?.bookings&&!changed&&<><p role="status"><strong>{data.bookings.length} matches suggested.</strong> No court reservations have been made.</p>
     {data.confirmation?.status==="review"&&<button className="es-primary" type="button" disabled={busy} onClick={()=>void save()}>{busy?"Saving…":data.confirmation.revision?"Replace private court plan":"Save private court plan"}</button>}
     {data.confirmation?.status==="saved"&&<p role="status"><strong>Private court plan saved.</strong> These times are not live court reservations. Check selected courts again if the event changes.</p>}
     <ul className="es-multi-list">{data.bookings.map(b=><li key={b.fixture}><div><strong>{b.fixture} · {b.court}</strong><p>{b.date} · {time(b.start)}–{time(b.start+b.minutes)}</p></div></li>)}</ul></>}
   {onCourts&&<button className="es-secondary" type="button" disabled={busy} onClick={onCourts}>Edit venue courts and timing</button>}
 </section>;
}
