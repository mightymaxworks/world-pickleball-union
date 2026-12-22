"use client";
import {useCreatorLocale} from "./creator-locale";


import {useEffect,useId,useRef,useState} from "react";
import type {EventDraft} from "@/lib/events/model";
import {MAX_VENUE_COURTS,parseVenueInput,type VenueRecord} from "@/lib/venues/model";

type Update=<K extends keyof EventDraft>(key:K,value:EventDraft[K])=>void;
type Props={draft:EventDraft;change:Update;organisation:string;required?:boolean;community?:boolean};
const MAX_EVENT_COURTS=16;
const COMMON_TIME_ZONES=["Asia/Singapore","Asia/Shanghai","Asia/Hong_Kong","Asia/Thimphu","Asia/Kuala_Lumpur","Asia/Bangkok","Asia/Tokyo","Asia/Seoul","Asia/Kolkata","Asia/Dubai","Australia/Sydney","Pacific/Auckland","Europe/London","Europe/Paris","America/New_York","America/Los_Angeles","UTC"];
export default function VenuePicker({draft,change,organisation,required=false,community=false}:Props){
  const {t,locale,issue}=useCreatorLocale();
 const [open,setOpen]=useState(false),[available,setAvailable]=useState<boolean>(),
  [results,setResults]=useState<VenueRecord[]>([]),[loading,setLoading]=useState(false),
  [creating,setCreating]=useState(false),[saving,setSaving]=useState(false),
  [error,setError]=useState(""),[notice,setNotice]=useState(""),[selected,setSelected]=useState<VenueRecord>(),
  [entry,setEntry]=useState({name:"",localName:"",country:"",city:"",timezone:"",address:"",count:community?0:2,names:""});
 const input=useRef<HTMLInputElement>(null),skipFocus=useRef(false);
 const timeZoneListId=useId();
 const [timeZones,setTimeZones]=useState(COMMON_TIME_ZONES);
 useEffect(()=>{
  if(!open||creating)return;
  const controller=new AbortController();
  const timer=window.setTimeout(async()=>{
   setLoading(true);setError("");
   try{
    const query=new URLSearchParams({organisation,q:draft.venue});
    const response=await fetch("/api/event-studio/venues?"+query,{signal:controller.signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Venue search is unavailable.");
    if(!controller.signal.aborted){setAvailable(!!data.available);setResults(data.venues??[]);}
   }catch(err){if(!controller.signal.aborted){setError(err instanceof Error?err.message:"Venue search is unavailable.");setAvailable(undefined);setResults([]);}}
   finally{if(!controller.signal.aborted)setLoading(false);}
  },180);
  return()=>{window.clearTimeout(timer);controller.abort();};
 },[open,creating,organisation,draft.venue]);
 useEffect(()=>{
  if(!draft.venueId||selected?.id===draft.venueId)return;
  const abort=new AbortController();
  fetch("/api/event-studio/venues?"+new URLSearchParams({organisation,id:draft.venueId}),{signal:abort.signal}).then(async response=>{
   if(!response.ok)return;
   const data=await response.json();
   if(!abort.signal.aborted&&data.venue)setSelected(data.venue);
  }).catch(()=>{/* Existing event name remains usable if catalogue is temporarily offline. */});
  return()=>abort.abort();
 },[organisation,draft.venueId,selected?.id]);
 useEffect(()=>{
  if(!creating)return;
  const parent=input.current?.closest("form");
  const block=(event:SubmitEvent)=>{event.preventDefault();event.stopImmediatePropagation();setError("Finish or cancel creating the venue first.");};
  parent?.addEventListener("submit",block,true);
  return()=>parent?.removeEventListener("submit",block,true);
 },[creating]);
 const linked=selected?.id===draft.venueId?selected:results.find(v=>v.id===draft.venueId);
 function focusInput(){skipFocus.current=true;input.current?.focus();skipFocus.current=false;}
 function selectVenue(venue:VenueRecord,reused=false){
  const same=draft.venueId===venue.id;
  change("venue",venue.name);
  change("venueId",venue.id);
  change("venueCourtIds",same?draft.venueCourtIds??[]:venue.courts.slice(0,MAX_EVENT_COURTS).map(c=>c.id));
  if(!same)change("timezone",venue.timezone);
  setSelected(venue);setCreating(false);setOpen(false);setError("");
  setNotice(reused?"Existing venue selected.":venue.name+" selected.");
  focusInput();
 }
 function useNameOnce(){
  change("venueId",undefined);change("venueCourtIds",undefined);
  setSelected(undefined);setOpen(false);setCreating(false);setNotice("Venue name will be used for this event only.");
  focusInput();
 }
 function beginCreation(){
  if(typeof Intl.supportedValuesOf==="function")setTimeZones([...new Set([...COMMON_TIME_ZONES,...Intl.supportedValuesOf("timeZone")])]);
  setEntry({name:draft.venue.trim(),localName:"",country:"",city:"",timezone:"",address:"",count:community?0:2,names:""});
  setCreating(true);setError("");setNotice("");
 }
 async function saveVenue(){
  if(saving)return;
  const names=entry.names.split("\n").map(x=>x.trim()).filter(Boolean);
  const count=entry.count;
  if(!Number.isInteger(count)||count<0||count>MAX_VENUE_COURTS){setError("Enter between 0 and "+MAX_VENUE_COURTS+" venue courts.");return;}
  const parsed=parseVenueInput({...entry,courtNames:names.length?names:Array.from({length:count},(_,i)=>"Court "+(i+1))});
  if(!parsed){setError("Enter the venue name, country, city, valid time zone and unique court names.");return;}
  setSaving(true);setError("");
  try{
   const response=await fetch("/api/event-studio/venues",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({organisation,venue:parsed})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"Couldn’t save the venue.");
   selectVenue(data.venue,!!data.reused);
  }catch(err){setError(err instanceof Error?err.message:"Couldn’t save the venue.");}
  finally{setSaving(false);}
 }
 const courtIds=draft.venueCourtIds??[];
 return <div className="es-venue-picker">
  <label>{t("Venue")}<input ref={input} required={required} maxLength={160} value={draft.venue} placeholder={t("Search or enter a venue")}
   onFocus={()=>{if(!skipFocus.current)setOpen(true);}}
   onChange={e=>{change("venue",e.target.value);change("venueId",undefined);change("venueCourtIds",undefined);
     setSelected(undefined);setNotice("");setCreating(false);setOpen(true);}}/></label>
  <button type="button" className="es-venue-link" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setCreating(false);setError("");}}>
   {open?t("Close venue search"):t("Find or create venue")}
  </button>
  {draft.venueId&&<p className="es-venue-selected" role="status">{locale==="zh-Hans"?"已选择注册场馆 · "+courtIds.length+" 片场地":"Registered venue selected · "+courtIds.length+" "+(courtIds.length===1?"court":"courts")}</p>}
  {!!notice&&<p role="status" className="es-venue-notice">{locale==="zh-Hans"&&selected&&notice===selected.name+" selected."?"已选择："+selected.name:issue(notice)}</p>}
  {open&&!creating&&<div className="es-venue-results" aria-label={t("Venue search")}>
    {loading?<p role="status">{t("Searching venues…")}</p>:available===false?
     <p>{t("The venue directory is not enabled here yet. You can still enter a venue name.")}</p>:available===true?
     <>{results.length?<ul>{results.map(v=><li key={v.id}><button type="button" className="es-venue-choice" onClick={()=>selectVenue(v)}>
       <span className="es-venue-mark" aria-hidden="true"><i/></span>
       <span><strong>{v.name}</strong>{v.localName&&<small>{v.localName}</small>}
       <small>{v.city}, {v.country} · {v.courts.length} {v.courts.length===1?t("court"):t("courts")}</small></span>
       <span aria-hidden="true">›</span>
     </button></li>)}</ul>:<p>{t("No matching venues. Create one to reuse it next time.")}</p>}
     <button type="button" className="es-secondary es-venue-create" onClick={beginCreation}>{t("+ Create a new venue")}</button></>:null}
     {draft.venue.trim()&&!draft.venueId&&<button type="button" className="es-venue-link" onClick={useNameOnce}>{t("Use this venue name once")}</button>}
  </div>}
  {open&&creating&&<fieldset className="es-venue-form" disabled={saving} onKeyDown={e=>{
    if(e.key==="Enter"&&e.target instanceof HTMLInputElement){e.preventDefault();void saveVenue();}
  }}>
   <legend>{t("Create a new venue")}</legend>
   <label>{t("Venue name")}<input maxLength={160} value={entry.name} onChange={e=>setEntry(v=>({...v,name:e.target.value}))}/></label>
   <div className="es-venue-fields">
    <label>{t("Country")}<input maxLength={80} value={entry.country} onChange={e=>setEntry(v=>({...v,country:e.target.value}))}/></label>
    <label>{t("City")}<input maxLength={80} value={entry.city} onChange={e=>setEntry(v=>({...v,city:e.target.value}))}/></label>
   </div>
   <label>{t("Venue time zone")}<input maxLength={100} list={timeZoneListId} placeholder={t("Choose or search, e.g. Asia/Shanghai")} value={entry.timezone} onChange={e=>setEntry(v=>({...v,timezone:e.target.value}))}/></label>
   <datalist id={timeZoneListId}>{timeZones.map(zone=><option key={zone} value={zone}/>)}</datalist>
   <small>{t("Choose the venue’s local time zone, even if you are organising from another country.")}</small>
   <label>{t("Number of venue courts")}<input type="number" min="0" max={MAX_VENUE_COURTS} value={Number.isNaN(entry.count)?"":entry.count} onChange={e=>setEntry(v=>({...v,count:e.target.valueAsNumber}))}/></label>
   <details><summary>{t("Optional venue details and custom court names")}</summary>
    <label>{t("Local-language name")}<input maxLength={160} value={entry.localName} onChange={e=>setEntry(v=>({...v,localName:e.target.value}))}/></label>
    <label>{t("Address")}<input maxLength={250} value={entry.address} onChange={e=>setEntry(v=>({...v,address:e.target.value}))}/></label>
    <label>{t("Custom court names")}<textarea rows={3} value={entry.names} maxLength={MAX_VENUE_COURTS*41} onChange={e=>setEntry(v=>({...v,names:e.target.value}))}/></label>
    <small>{t("One name per line. If supplied, these replace the numbered courts.")}</small>
   </details>
   <div className="es-venue-actions">
    <button className="es-primary" type="button" disabled={saving} onClick={()=>void saveVenue()}>{saving?t("Creating venue…"):t("Create and select venue")}</button>
    <button className="es-secondary" type="button" disabled={saving} onClick={()=>{setCreating(false);setError("");}}>{t("Cancel")}</button>
   </div>
  </fieldset>}
  {error&&<p className="es-error" role="alert">{issue(error)}</p>}
  {linked&&linked.courts.length>0&&!creating&&<details className="es-venue-courts">
   <summary>{locale==="zh-Hans"?"选择本赛事场地（"+courtIds.length+"）":"Choose courts for this event ("+courtIds.length+")"}</summary>
   <p>{locale==="zh-Hans"?"最多使用 "+MAX_EVENT_COURTS+" 片场地，用于初始化新场地计划；已保存计划不变。":"Use up to "+MAX_EVENT_COURTS+" courts. These initialise a new court plan; previously saved court plans remain unchanged."}</p>
   <div>{linked.courts.map(c=><label key={c.id} className="es-venue-court-option">
    <input type="checkbox" checked={courtIds.includes(c.id)} disabled={!courtIds.includes(c.id)&&courtIds.length>=MAX_EVENT_COURTS}
     onChange={e=>change("venueCourtIds",e.target.checked?[...courtIds,c.id]:courtIds.filter(id=>id!==c.id))}/>{c.name}
   </label>)}</div>
  </details>}
 </div>;
}
