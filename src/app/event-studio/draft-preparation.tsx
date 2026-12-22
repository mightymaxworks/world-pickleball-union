"use client";

import {useEffect,useState} from "react";
import {useStudioLocale} from "./studio-locale";
import {creatorIssue} from "@/lib/waypoint/creator-messages";
import {pilotGuideText} from "@/lib/waypoint/pilot-guide-messages";
import {draftPreparation,type DraftAction} from "@/lib/events/draft-preparation";
import type {EventRecord} from "@/lib/events/model";
import type {EntryWorkspace} from "./entries";

export type DraftNavigation={onSetup:()=>void;onVenue:()=>void;onEntries:()=>void;onDraw:()=>void;onCourtBoard:()=>void;onRehearse:()=>void;onReview:()=>void;onTeam?:(id:string)=>void};

export default function DraftPreparation({event,workspace,dirty,issues,refresh,busy=false,navigation,guide=false}:{
  event:EventRecord;workspace?:EntryWorkspace;dirty:boolean;issues:string[];refresh:string;busy?:boolean;navigation:DraftNavigation;guide?:boolean;
}){
  const {locale}=useStudioLocale(),t=(text:string)=>creatorIssue(locale,pilotGuideText(locale,text));
  const key=event.id+":"+refresh;
  const [venue,setVenue]=useState<{key:string;saved?:boolean}>();
  useEffect(()=>{
    const abort=new AbortController();
    fetch("/api/event-studio/schedule?"+new URLSearchParams({event:event.id}),{signal:abort.signal,cache:"no-store"})
      .then(async response=>{
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!abort.signal.aborted)setVenue({key,saved:Boolean(data.revision&&data.book?.plans?.[0]?.windows?.length)});
      }).catch(()=>{if(!abort.signal.aborted)setVenue({key});});
    return ()=>abort.abort();
  },[event.id,key]);
  const venueSaved=venue?.key===key?venue.saved:undefined;
  const allTeams=event.draft.divisions.length>0&&event.draft.divisions.every(d=>d.kind==="team");
  const ids=new Set(event.draft.divisions.filter(d=>d.kind!=="team").map(d=>d.id));
  const entriesStarted=workspace&&!allTeams?workspace.setups.some(s=>ids.has(s.divisionId))||
    workspace.registered.some(r=>ids.has(r.divisionId))||
    !!workspace.privateRosters?.some(r=>ids.has(r.id)&&r.count>0):undefined;
  const next=draftPreparation({issue:issues[0],dirty,venueSaved,entriesStarted});
  const steps:{id:DraftAction;label:string;detail:string;action:()=>void}[]=[
    {id:"setup",label:"Event details and divisions",detail:issues[0]??(dirty?"Changes not yet saved":"Draft details saved"),action:navigation.onSetup},
    {id:"venue",label:"Set up venue courts",detail:venueSaved===true?"Court hours saved":venueSaved===false?"Add court names and hours":"Court hours not verified",action:navigation.onVenue},
    {id:"entries",label:allTeams?"Prepare teams":"Prepare entries",detail:allTeams?"Review team rosters in the team desk":entriesStarted===true?"Entry setup or roster started":entriesStarted===false?"Add players or prepare registration":"Entry setup not verified",action:navigation.onEntries},
    {id:"draw",label:"Preview the draw",detail:"Check the competition format and matchups",action:navigation.onDraw},
    {id:"courts",label:"Open court board privately",detail:"Plan the courts and review match times",action:navigation.onCourtBoard},
    {id:"rehearse",label:"Open Rehearse",detail:"Practise without changing real scores",action:navigation.onRehearse},
  ];
  const recommended=steps.find(s=>s.id===next)!;
  return <section className="es-pilot-guide es-draft-preparation" lang={locale} aria-label={t(guide?"Tournament guide":"Event readiness")}>
    <h2>{t("Prepare your event privately")}</h2>
    <p>{t("Work through these steps in any order. Nothing here publishes your event or opens registration.")}</p>
    <div className="es-draft-next" aria-live="polite">
      <strong>{t("Suggested next step")}</strong>
      <p>{t(recommended.detail)}</p>
      <button type="button" className="es-primary" disabled={busy} onClick={recommended.action}>{t(recommended.label)}</button>
    </div>
    <ul className="es-draft-steps" aria-label={t("Preparation steps")}>
      {steps.filter(s=>s.id!==next).map(s=><li key={s.id}>
        <div><strong>{t(s.label)}</strong><p>{t(s.detail)}</p></div>
        <button type="button" className="es-secondary" disabled={busy} onClick={s.action}>{t(s.id==="courts"?"Open court board privately":s.id==="venue"?"Set up venue courts":s.id==="entries"?s.label:s.id==="draw"?"Preview draw":s.id==="rehearse"?"Open Rehearse":"Edit details")}</button>
      </li>)}
    </ul>
    {navigation.onTeam&&event.draft.divisions.filter(d=>d.kind==="team").map(d=><button key={d.id} type="button" className="es-secondary" disabled={busy} onClick={()=>navigation.onTeam?.(d.id)}>{t("Open team desk")} · {d.name}</button>)}
    <div className="es-draft-publish">
      <h3>{t("Ready to share?")}</h3>
      <p>{t("Review the public page before publishing. Registration and Go Live remain separate decisions.")}</p>
      <button type="button" className="es-secondary" disabled={busy} onClick={navigation.onReview}>{t("Review & publish")}</button>
    </div>
  </section>;
}

