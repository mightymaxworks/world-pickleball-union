"use client";
import {useEffect,useRef,useState} from "react";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {publicCourtName} from "@/lib/waypoint/public-messages";
import type {VisualCall} from "@/lib/scheduling/event-call-pilot";

type Pilot={enabled:boolean;ready:Pick<VisualCall,"code"|"date"|"court"|"time">[];calls:VisualCall[]};
export default function EventCallPilot({event,locale}:{event:string;locale:WaypointLocale}){
 const zh=locale==="zh-Hans",url="/api/event-studio/call-pilot";
 const [data,setData]=useState<Pilot>(),[armed,setArmed]=useState(false),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 const running=useRef(false),auto=useRef(false),mounted=useRef(true);
 const t=zh?{title:"自动叫场（演练）",help:"仅用于虚构赛事。通过场馆屏幕及参赛球员的站内通知叫场，不播放声音。比赛仍须由裁判开始。",start:"开启自动叫场",pause:"暂停自动叫场",call:"立即叫场",empty:"暂无符合条件的比赛。",active:"已叫场",ack:"已确认人数",error:"叫场服务暂不可用。自动叫场已暂停。",on:"自动叫场已开启",off:"自动叫场未开启"}:{title:"Automatic court calls (rehearsal)",help:"Fictional events only. Calls appear on the venue screen and in the players’ My Updates. No audio plays. The referee still starts the match.",start:"Enable automatic calls",pause:"Pause automatic calls",call:"Call now",empty:"No eligible matches yet.",active:"Called to court",ack:"Acknowledged",error:"Court calls unavailable. Automatic calls paused.",on:"Automatic calls on",off:"Automatic calls off"};
 const stop=()=>{auto.current=false;setArmed(false);};
 async function cycle(code?:string,manual=false){
  if(running.current||document.hidden)return;
  running.current=true;setBusy(true);
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetch(url+"?"+new URLSearchParams({event}),{cache:"no-store",signal:controller.signal});
   if(!r.ok)throw Error("unavailable");
   let next=await r.json() as Pilot;
   if(next.enabled&&(manual||auto.current)&&!document.hidden&&next.ready.length){
    const selected=code??next.ready[0].code;
    if(next.ready.some(c=>c.code===selected)){
     const post=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,code:selected}),signal:controller.signal});
     if(!post.ok)throw Error("unavailable");
     const updated=await fetch(url+"?"+new URLSearchParams({event}),{cache:"no-store",signal:controller.signal});
     if(!updated.ok)throw Error("unavailable");
     next=await updated.json() as Pilot;
    }
   }
   if(mounted.current&&!document.hidden){setData(next);setFailed(false);if(!next.enabled)stop();}
  }catch{if(mounted.current){setData(undefined);setFailed(true);stop();}}
  finally{clearTimeout(deadline);running.current=false;if(mounted.current)setBusy(false);}
 }
 useEffect(()=>{
  mounted.current=true;auto.current=false;
  const visible=()=>{if(document.hidden){stop();setData(undefined);}else void cycle();};
  document.addEventListener("visibilitychange",visible);
  const first=setTimeout(()=>void cycle(),0);const interval=setInterval(()=>void cycle(),5000);
  return ()=>{mounted.current=false;auto.current=false;clearTimeout(first);clearInterval(interval);document.removeEventListener("visibilitychange",visible);};
 // event identity is fixed for this mounted studio view
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[event]);
 if(!data?.enabled)return failed?<p role="status" className="wp-call-warning">{t.error}</p>:null;
 return <section className="wp-call-panel"><h2>{t.title}</h2><p>{t.help}</p>
  <button type="button" className="wp-call-primary" onClick={()=>{if(armed)stop();else{auto.current=true;setArmed(true);void cycle();}}}>{armed?t.pause:t.start}</button>
  <p role="status">{armed?t.on:t.off}</p>
  {data.ready.length?<ul className="wp-call-list">{data.ready.map(c=><li key={c.code}><strong>{c.code}</strong><span>{publicCourtName(locale,c.court)} · {c.time}</span><button type="button" disabled={busy||armed} onClick={()=>void cycle(c.code,true)}>{t.call}</button></li>)}</ul>:<p>{t.empty}</p>}
  {!!data.calls.length&&<><h3>{t.active}</h3><ul className="wp-call-list">{data.calls.map(c=><li key={c.id} data-call-id={c.id}><strong>{c.code}</strong><span>{publicCourtName(locale,c.court)} · {t.ack}: {c.ackCount??0}</span></li>)}</ul></>}
 </section>;
}
