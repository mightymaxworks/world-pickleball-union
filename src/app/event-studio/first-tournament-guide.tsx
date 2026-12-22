"use client";

import { useEffect, useState } from "react";
import {useStudioLocale} from "./studio-locale";
import {rehearsalText} from "@/lib/waypoint/rehearsal-messages";
import {pilotGuideText,pilotEntryDeadline} from "@/lib/waypoint/pilot-guide-messages";
import DraftPreparation, {type DraftNavigation} from "./draft-preparation";
import { pilotGuide, type PilotGuideAction, type PilotMatchProgress } from "@/lib/events/pilot-guide";
import { registrationStage } from "@/lib/entries/workspace";
import type { EventRecord } from "@/lib/events/model";
import { unavailableReason, type EntryWorkspace } from "./entries";

export default function FirstTournamentGuide({event,workspace,issues,dirty,refresh,busy,onStep,selected,onSelect,navigation,divisionControlled=false}:{
  event:EventRecord;workspace?:EntryWorkspace;issues:string[];dirty:boolean;refresh:string;busy:boolean;
  onStep:(action:PilotGuideAction,division?:string)=>void;selected:string;onSelect:(id:string)=>void;navigation:DraftNavigation;divisionControlled?:boolean;
}){
  const {locale}=useStudioLocale(),t=(text:string)=>pilotGuideText(locale,text);
  const [hidden,setHidden]=useState(false);
  const [retry,setRetry]=useState(0);
  const [loaded,setLoaded]=useState<{key:string;progress?:PilotMatchProgress;error?:boolean}>();
  const published=event.publishedRevision!==null;
  const eligible=published&&workspace?.share?event.draft.divisions.filter(d=>workspace.share?.divisions.includes(d.id)):event.draft.divisions;
  const unpublishedSelected=divisionControlled&&published&&!!selected&&!eligible.some(d=>d.id===selected);
  const division=eligible.find(d=>d.id===selected)??(unpublishedSelected?undefined:eligible[0]);
  const divisionId=division?.id;
  const registered=workspace?.registered.find(r=>r.divisionId===divisionId);
  const setup=workspace?.setups.find(s=>s.divisionId===division?.id)?.settings;
  const stage=workspace&&division?registrationStage({
    live:registered,settings:setup,unavailable:unavailableReason(division),
    page:{date:event.draft.date,timezone:event.draft.timezone,publishedCurrent:event.revision===event.publishedRevision&&!dirty,payments:false},
  }):undefined;
  const key=event.id+":"+divisionId+":"+refresh+":"+retry;
  const needProgress=!unpublishedSelected&&published&&stage?.stage==="closed"&&!hidden;
  useEffect(()=>{
    if(!needProgress||!divisionId)return;
    const abort=new AbortController();
    const url="/api/event-studio/run?"+new URLSearchParams({event:event.id,division:divisionId,view:"pilot-guide"});
    fetch(url,{signal:abort.signal,cache:"no-store"})
      .then(async r=>{
        if(!r.ok)throw Error();
        const {progress}=await r.json() as {progress:PilotMatchProgress};
        if(!abort.signal.aborted)setLoaded({key,progress});
      }).catch(()=>{if(!abort.signal.aborted)setLoaded({key,error:true});});
    return ()=>abort.abort();
  },[needProgress,event.id,key,divisionId]);
  if(hidden)return <button className="es-secondary" type="button" onClick={()=>setHidden(false)}>{t("Show tournament guide")}</button>;
  const active=loaded?.key===key?loaded:undefined;
  const deadline=registered?.closesAt?pilotEntryDeadline(locale,registered.closesAt,event.draft.timezone):undefined;
  const next=pilotGuide({published,issue:issues[0],registration:stage?.stage,registrationDetail:stage?.detail,
    confirmed:registered?.counts?.confirmed??0,deadline,progress:active?.progress},locale);
  if(!published)return <DraftPreparation event={event} workspace={workspace} issues={issues} dirty={dirty} refresh={refresh} busy={busy} navigation={navigation} guide/>;
  return <section className="es-pilot-guide" lang={locale} aria-label={t("Tournament guide")}>
    <p className="es-kicker">{t(next.step===8?"Finish the event":"Next step")}</p>
    {!divisionControlled&&eligible.length>1&&<label>{t("Guide division")}<select value={divisionId??""} onChange={e=>onSelect(e.target.value)}>
      {eligible.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>}
    {unpublishedSelected?<><h2>{rehearsalText(locale,"Selected division is not published yet.")}</h2><p>{rehearsalText(locale,"Review the event programme to publish this division before opening its registration.")}</p><button className="es-primary" type="button" disabled={busy} onClick={navigation.onReview}>{rehearsalText(locale,"Review programme changes")}</button></>:<>
    <div aria-live="polite">
      <h2>{published&&division?.kind==="team"?t("Run the team division"):needProgress&&active?.error?t("Couldn’t check match-day progress"):next.title}</h2>
      <p>{published&&division?.kind==="team"?t("Use the team desk for the format, captains, lineups, courts and verified team results."):needProgress&&active?.error?t("Refresh the guide or use the Live tools as usual. Your event hasn’t changed."):next.detail}</p>
    </div>
    {published&&division?.kind==="team"?<button className="es-primary" type="button" disabled={busy} onClick={()=>onStep("setup",divisionId)}>{t("Open team desk")}</button>:next.action?<button className="es-primary" type="button" disabled={busy} onClick={()=>next.action&&onStep(next.action,divisionId)}>{next.label}</button>:
      needProgress&&active?.error?<button className="es-primary" type="button" onClick={()=>setRetry(n=>n+1)}>{t("Refresh guide")}</button>:
      !workspace&&published?<button className="es-secondary" type="button" disabled={busy} onClick={()=>onStep("entries",divisionId)}>{t("Open Players")}</button>:null}
    </>}
    <details className="es-pilot-steps">
      <summary>{t("See the full walkthrough")}</summary>
      <ol>
        {["Prepare privately; publish the page when ready","Set up and open entries","Invite players","Check in players, lock the draw and schedule courts",
          "Rehearse and confirm Go Live","Run matches and verify scores","Publish verified results","Sign off and download the receipt"].map((step,i)=>
            <li key={step} aria-current={i+1===next.step?"step":undefined}>{t(step)}</li>)}
      </ol>
      <button className="es-secondary" type="button" onClick={()=>setHidden(true)}>{t("Hide guide for this visit")}</button>
    </details>
  </section>;
}

