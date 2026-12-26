"use client";
import Link from "next/link";
import PlayerCourtCalls from "./player-court-calls";
import PlayerInbox from "./player-inbox";
import {useCallback,useEffect,useRef,useState} from "react";
import {PublicCourtName,PublicDate,PublicTimezone} from "@/app/event-studio/public-locale";
import {useStudioLocale} from "@/app/event-studio/studio-locale";
import {updateCopy,type PlayerUpdateFeed,type PlayerUpdate} from "@/lib/player-updates/model";

type State={kind:"loading"}|{kind:"signed-out"}|{kind:"unavailable"}|{kind:"ready";feed:PlayerUpdateFeed};
export default function PlayerUpdates(){
 const {locale,brand,ready}=useStudioLocale(),t=updateCopy[locale];
 useEffect(()=>{
  if(!ready)return;
  const previous=document.title,previousLang=document.documentElement.lang;
  const name=brand==="WPU"?(locale==="zh-Hans"?"世界匹克球联盟":"World Pickleball Union"):brand;
  const title=t.title+" | "+name;
  const synchronize=()=>{if(document.title!==title)document.title=title;};
  document.documentElement.lang=locale;
  synchronize();
  // App Router metadata may arrive after hydration on a cold page load.
  const metadata=new MutationObserver(synchronize);
  metadata.observe(document.head,{childList:true,subtree:true,characterData:true});
  metadata.observe(document.body,{childList:true});
  return ()=>{
   metadata.disconnect();
   if(document.title===title)document.title=previous;
   if(document.documentElement.lang===locale)document.documentElement.lang=previousLang;
  };
 },[locale,brand,ready,t.title]);
 const [state,setState]=useState<State>({kind:"loading"});
 const running=useRef<AbortController|null>(null),stopped=useRef(false);
 const refresh=useCallback(async()=>{
  if(running.current||stopped.current)return;
  const controller=new AbortController();running.current=controller;
  try{
   const response=await fetch("/api/passport/updates",{cache:"no-store",credentials:"same-origin",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
   if(controller.signal.aborted)return;
   if(response.status===401){stopped.current=true;setState({kind:"signed-out"});return;}
   if(!response.ok)throw Error("unavailable");
   const feed=await response.json() as PlayerUpdateFeed;
   if(feed.version!==1||!Array.isArray(feed.updates)||feed.updates.length>30||!Number.isFinite(Date.parse(feed.generatedAt)))throw Error("unavailable");
   if(!controller.signal.aborted)setState({kind:"ready",feed});
  }catch{if(!controller.signal.aborted)setState({kind:"unavailable"});}
  finally{if(running.current===controller)running.current=null;}
 },[]);
 useEffect(()=>{
  stopped.current=false;
  const visible=()=>{if(!document.hidden)void refresh();};
  const first=window.setTimeout(visible,0);
  const timer=window.setInterval(visible,20000);
  document.addEventListener("visibilitychange",visible);
  return ()=>{stopped.current=true;running.current?.abort();running.current=null;window.clearTimeout(first);window.clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
 },[refresh]);
 const time=(seconds:number,timezone:string)=>{
  try{return new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-SG",{dateStyle:"medium",timeStyle:"short",timeZone:timezone}).format(seconds*1000);}
  catch{return new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-SG",{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"}).format(seconds*1000)+" UTC";}
 };
 const action=(u:PlayerUpdate)=>u.kind==="results"?t.results:u.match?t.match:t.details;
 return <section className="es-gate es-entry-loop wp-updates" lang={locale}>
  <Link href="/passport/entries">{t.back}</Link>
  <h1>{t.title}</h1><p>{t.intro}</p>
  {state.kind!=="signed-out"&&<div className="es-reg-actions"><button type="button" className="es-secondary" onClick={()=>void refresh()}>{t.refresh}</button><span className="wp-updates-auto">{t.auto}</span></div>}
  {state.kind==="loading"?<p role="status">{t.loading}</p>:state.kind==="signed-out"?<><p role="status">{t.signedOut}</p><Link className="es-primary" href="/join?mode=login&from=passport-entries">{t.signIn}</Link></>:
   state.kind==="unavailable"?<p role="status">{t.unavailable}</p>:
   <>
    <p className="wp-updates-auto">{t.checked}: <time dateTime={state.feed.generatedAt}>{new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-SG",{timeStyle:"short"}).format(new Date(state.feed.generatedAt))}</time></p>
    <PlayerCourtCalls/>
    {state.feed.teamUnavailable&&<p role="status" className="es-error">{t.teamUnavailable}</p>}
    {state.feed.updates.length===0?<><p role="status">{t.empty}</p><Link className="es-primary" href="/events">{t.event}</Link></>:
     <ul className="wp-updates-list">{state.feed.updates.map(u=><li key={u.key} className={"wp-updates-card"+(u.kind==="schedule-changed"||u.kind==="place"||u.kind==="pay"?" wp-updates-action":"")}>
       <h2>{t.kinds[u.kind]}</h2><p className="wp-updates-event">{u.event[locale]} · {u.division[locale]}</p>
       {u.match?<><p><strong><PublicDate value={u.match.date}/> · {u.match.time} · <PublicCourtName value={u.match.court}/></strong></p>
        {u.previous&&<p>{t.previous}: <PublicDate value={u.previous.date}/> · {u.previous.time} · <PublicCourtName value={u.previous.court}/></p>}
        <p className="wp-updates-auto">{t.venue} · <PublicTimezone value={u.timezone}/></p></>:<p><PublicDate value={u.date}/></p>}
       {u.deadline&&<p>{t.deadline}: <strong>{time(u.deadline,u.timezone)}</strong> · <PublicTimezone value={u.timezone}/></p>}
       <Link className="es-secondary" href={u.href}>{action(u)}</Link>
     </li>)}</ul>}
    <p className="wp-updates-auto">{t.notice}</p>
    <PlayerInbox/>
   </>}
 </section>;
}

