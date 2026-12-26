"use client";
import {useOperationsLocale} from "./operations-locale";

import {useEffect,useState} from "react";
import {timeText} from "@/lib/scheduling/planner";
import WorkspacePanel from "./workspace-panel";

type Slot={court:string;date:string;start:number};
type Review={receipt:string;expiresAt:number;court:number;start:number;before:Slot;after:Slot};
type Target={division:string;fixture:string;match:string;revision:number};
const endpoint="/api/event-studio/private-team";

export default function TeamAttentionMove({event,target,title,close,saved}:{event:string;target:Target;title:string;close:()=>void;saved:()=>void;}){
  const {t,date,court,message}=useOperationsLocale();
  const [review,setReview]=useState<Review>();
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const {division,fixture,match,revision}=target;
  useEffect(()=>{
    const abort=new AbortController();
    void (async()=>{
      try{
        const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},signal:abort.signal,
          body:JSON.stringify({event,action:"review-team-move",division,fixture,match,revision,preview:true})});
        const result=await response.json();
        if(abort.signal.aborted)return;
        if(response.ok&&result.preview)setReview(result.preview);
        else setError(result.error??"No safe move could be checked.");
      }catch{if(!abort.signal.aborted)setError("Couldn’t check a later team booking. Try again.");}
    })();
    return ()=>abort.abort();
  },[event,division,fixture,match,revision]);
  async function confirm(){
    if(!review||saving)return;
    setSaving(true);
    try{
      const {receipt,expiresAt,court,start}=review;
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:"review-team-move",division,fixture,match,revision,receipt,expiresAt,court,start,confirmed:true})});
      const result=await response.json();
      if(response.ok){saved();return;}
      setReview(undefined);
      setError(result.error??"The team schedule changed. Close and review again.");
    }catch{setReview(undefined);setError("Couldn’t confirm the team move. Refresh the schedule before retrying.");}
    finally{setSaving(false);}
  }
  const slot=(value:Slot)=>court(value.court)+" · "+date(value.date)+" · "+timeText(value.start);
  return <WorkspacePanel title={t("Move team match")} onClose={close} busy={saving}>
    <p><strong>{title}</strong></p>
    {!review&&!error&&<p role="status">{t("Checking one later booking…")}</p>}
    {error&&<p role="alert">{message(error)}</p>}
    {review&&<section aria-label={t("Recommended move")} className="es-court-plan-result">
      <h3>{t("Recommended move")}</h3>
      <p>{t("Current")} · {slot(review.before)}</p>
      <p>{t("New")} · {slot(review.after)}</p>
      <p>{t("Only this team match will move. Nothing changes until you confirm.")}</p>
      <button type="button" className="es-primary" disabled={saving} onClick={()=>void confirm()}>{t(saving?"Saving…":"Confirm move")}</button>
    </section>}
  </WorkspacePanel>;
}
