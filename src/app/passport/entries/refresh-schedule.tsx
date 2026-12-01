"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export default function RefreshSchedule(){
  const router=useRouter(),[pending,startTransition]=useTransition();
  return <button className="es-secondary" type="button" disabled={pending}
    onClick={()=>startTransition(()=>router.refresh())}>{pending?"Refreshing…":"Refresh schedule"}</button>;
}
