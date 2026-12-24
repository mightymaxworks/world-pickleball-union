"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {usePassportLocale} from "./passport-locale";
import {unreadPassportCount} from "@/lib/waypoint/passport-messages";

// Account-scoped, read-only recent history count. Court calls and current
// match status remain available on the updates page regardless of this count.
export default function PlayerUpdatesShortcut(){
 const {t}=usePassportLocale();
 const [count,setCount]=useState<number|null>(null);
 useEffect(()=>{
  let pending:AbortController|null=null,stopped=false;
  const refresh=async()=>{
   if(stopped||pending||document.hidden)return;
   const controller=new AbortController();pending=controller;
   try{
    const response=await fetch("/api/passport/inbox",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
    if(controller.signal.aborted)return;
    if(response.status===401){stopped=true;setCount(null);return;}
    const unread=response.ok?unreadPassportCount(await response.json()):null;
    if(!controller.signal.aborted)setCount(unread);
   }catch{if(!controller.signal.aborted)setCount(null);}
   finally{if(pending===controller)pending=null;}
  };
  const first=window.setTimeout(refresh,0),timer=window.setInterval(refresh,20000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{stopped=true;pending?.abort();window.clearTimeout(first);window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
 },[]);
 return <Link className="pp-button pp-secondary" href="/passport/updates">
  {t("My updates")}
  {count!==null&&count>0&&<span className="pp-updates-count" data-unread-count={count} aria-live="polite" aria-label={t("Recent unread messages")+": "+count}>{count}</span>}
 </Link>;
}
