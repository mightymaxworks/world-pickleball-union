"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function RefreshSchedule({auto=false}:{auto?:boolean}){
  const router=useRouter(),[pending,startTransition]=useTransition();
  useEffect(()=>{
    if(!auto)return;
    const timer=window.setInterval(()=>{if(!document.hidden)router.refresh();},20000);
    return ()=>window.clearInterval(timer);
  },[auto,router]);
  return <button className="es-secondary" type="button" disabled={pending}
    onClick={()=>startTransition(()=>router.refresh())}>{pending?"Refreshing…":"Refresh schedule"}</button>;
}
