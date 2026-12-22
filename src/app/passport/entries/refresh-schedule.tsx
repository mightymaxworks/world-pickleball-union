"use client";
import {usePublicLocale} from "@/app/event-studio/public-locale";


import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function RefreshSchedule({auto=false}:{auto?:boolean}){
  const {t}=usePublicLocale();
  const router=useRouter(),[pending,startTransition]=useTransition();
  useEffect(()=>{
    if(!auto)return;
    const timer=window.setInterval(()=>{if(!document.hidden)router.refresh();},20000);
    return ()=>window.clearInterval(timer);
  },[auto,router]);
  return <button className="es-secondary" type="button" disabled={pending}
    onClick={()=>startTransition(()=>router.refresh())}>{pending?t("Refreshing…"):t("Refresh schedule")}</button>;
}

