"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LegacySection(){
  const router=useRouter();
  useEffect(()=>{
    const views:Record<string,[string,string?]>={
      "#approved-organisers":["approved","approved"],
      "#competition-enquiries":["enquiries","enquiries"],
      "#host-applications":["history"],
    };
    function follow(){
      const query=new URLSearchParams(window.location.search);
      if(query.has("view"))return;
      const target=views[window.location.hash];
      if(!target)return;
      const [view,key]=target;
      const page=key?query.get(key):null;
      router.replace("/workspaces/tournament-admin?view="+view+(key&&page?"&"+key+"="+encodeURIComponent(page):""));
    }
    follow();
    window.addEventListener("hashchange",follow);
    return ()=>window.removeEventListener("hashchange",follow);
  },[router]);
  return null;
}
