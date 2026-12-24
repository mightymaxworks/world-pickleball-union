"use client";
import Link from "next/link";
import {useEffect,useState,useRef} from "react";
import {useStudioLocale} from "@/app/event-studio/studio-locale";
import {publicCourtName} from "@/lib/waypoint/public-messages";
import type {VisualCall} from "@/lib/scheduling/event-call-pilot";
export default function PlayerCourtCalls(){
 const {locale}=useStudioLocale(),zh=locale==="zh-Hans";
 const [calls,setCalls]=useState<VisualCall[]>([]),[pending,setPending]=useState(""),[failed,setFailed]=useState(false);
 const alive=useRef(false),running=useRef(false);
 const t=zh?{title:"请前往球场",pilot:"演练叫场",ack:"确认收到",received:"已确认",view:"查看场馆屏幕",error:"暂时无法获取叫场通知，请联系赛事服务台。"}:{title:"Report to court",pilot:"Rehearsal court call",ack:"Acknowledge",received:"Acknowledged",view:"View venue screen",error:"Court calls unavailable. Please check with the event desk."};
 async function refresh(){
  if(running.current||document.hidden)return;
  running.current=true;
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),8000);
  try{const r=await fetch("/api/passport/calls",{cache:"no-store",signal:controller.signal});
   if(!r.ok)throw Error("unavailable");const result=await r.json();
   if(alive.current&&!document.hidden){setCalls(result.calls);setFailed(false);}
  }catch{if(alive.current){setCalls([]);setFailed(true);}}
  finally{clearTimeout(deadline);running.current=false;}
 }
 useEffect(()=>{
  alive.current=true;void refresh();const timer=setInterval(()=>void refresh(),5000);
  const visible=()=>{if(document.hidden)setCalls([]);else void refresh();};
  document.addEventListener("visibilitychange",visible);
  return ()=>{alive.current=false;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 async function ack(id:string){
  setPending(id);
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),8000);
  try{const r=await fetch("/api/passport/calls",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id}),signal:controller.signal});
   if(!r.ok)throw Error("unavailable");
   setCalls(old=>old.map(c=>c.id===id?{...c,acknowledged:true}:c));
  }catch{setCalls([]);setFailed(true);}
  finally{clearTimeout(deadline);setPending("");void refresh();}
 }
 return <>{failed&&<p role="status">{t.error}</p>}{!!calls.length&&<section aria-label={t.title} aria-live="polite"><h2>{t.title}</h2>{calls.map(c=><article key={c.id} data-call-id={c.id} style={{border:"2px solid currentColor",borderRadius:12,padding:16,marginBlock:12}}>
  <p>{t.pilot}</p><h3>{publicCourtName(locale,c.court)}</h3><p>{c.code} · {c.time}</p>
  <button type="button" disabled={!!pending||c.acknowledged} onClick={()=>void ack(c.id)}>{c.acknowledged?t.received:t.ack}</button>
  <p><Link href={"/events/"+encodeURIComponent(c.slug)+"/display?lang="+locale}>{t.view}</Link></p>
 </article>)}</section>}</>;
}
