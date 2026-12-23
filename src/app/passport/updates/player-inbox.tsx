"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useStudioLocale} from "@/app/event-studio/studio-locale";
import {inboxCopy,type InboxFeed,isInboxKind,isNoticeId} from "@/lib/player-updates/inbox-model";

type State={kind:"loading"}|{kind:"ready";feed:InboxFeed}|{kind:"unavailable"}|{kind:"signed-out"};
export default function PlayerInbox(){
 const {locale}=useStudioLocale(),t=inboxCopy[locale];
 const [state,setState]=useState<State>({kind:"loading"});
 const [unreadOnly,setUnreadOnly]=useState(false),[event,setEvent]=useState(""),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null),stopped=useRef(false);
 const load=useCallback(async(id?:string)=>{
  if(active.current||stopped.current)return;
  const controller=new AbortController();active.current=controller;
  setBusy(true);
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
  const url="/api/passport/inbox";
  try{
   if(id){
    const marked=await fetch(url,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({id}),signal});
    if(marked.status===401){stopped.current=true;if(!controller.signal.aborted)setState({kind:"signed-out"});return;}
    if(!marked.ok)throw Error("receipt unavailable");
   }
   const r=await fetch(url,{credentials:"same-origin",cache:"no-store",signal});
   if(controller.signal.aborted)return;
   if(r.status===401){stopped.current=true;setState({kind:"signed-out"});return;}
   if(!r.ok)throw Error("unavailable");
   const feed=await r.json() as InboxFeed;
   if(feed.version!==1||!Array.isArray(feed.notices)||feed.notices.length>50||feed.unread!==feed.notices.filter(n=>!n.read).length||
    feed.notices.some(n=>!isNoticeId(n.id)||!isInboxKind(n.kind)||typeof n.read!=="boolean"||typeof n.previous!=="boolean"||!Number.isFinite(Date.parse(n.occurredAt))))throw Error("unavailable");
   if(!controller.signal.aborted)setState({kind:"ready",feed});
  }catch{if(!controller.signal.aborted)setState({kind:"unavailable"});}
  finally{if(active.current===controller){active.current=null;if(!controller.signal.aborted)setBusy(false);}}
 },[]);
 useEffect(()=>{
  stopped.current=false;
  const refresh=()=>{if(!document.hidden)void load();};
  const first=window.setTimeout(refresh,0),timer=window.setInterval(refresh,20000);
  document.addEventListener("visibilitychange",refresh);
  return ()=>{stopped.current=true;active.current?.abort();active.current=null;window.clearTimeout(first);window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
 },[load]);
 if(state.kind==="loading"||state.kind==="signed-out"||state.kind==="ready"&&!state.feed.notices.length)return null;
 const notices=state.kind==="ready"?state.feed.notices:[];
 const eventOptions=new Map(notices.map(n=>[n.eventKey,n.event[locale]]));
 const chosen=eventOptions.has(event)?event:"";
 const filtered=notices.filter(n=>(!unreadOnly||!n.read)&&(!chosen||n.eventKey===chosen));
 const format=new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-SG",{dateStyle:"medium",timeStyle:"short"});
 return <section className="wp-inbox" lang={locale} aria-label={t.title}>
  <div className="wp-inbox-heading"><h2>{t.title}</h2>{state.kind==="ready"&&<span className="wp-inbox-count" aria-live="polite">{t.unread}: {state.feed.unread}</span>}</div>
  <p className="wp-updates-auto">{t.intro}</p>
  <button type="button" className="es-secondary" disabled={busy} onClick={()=>void load()}>{t.refresh}</button>
  {state.kind==="unavailable"?<p role="status">{t.unavailable}</p>:<>
   <div className="wp-inbox-filters">
    <div role="group" aria-label={t.filter} className="wp-inbox-tabs">
      <button type="button" className="es-secondary" aria-pressed={!unreadOnly} onClick={()=>setUnreadOnly(false)}>{t.all}</button>
      <button type="button" className="es-secondary" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(true)}>{t.unread}</button>
    </div>
    {eventOptions.size>1&&<label>{t.events}<select value={chosen} onChange={e=>setEvent(e.target.value)}><option value="">{t.allEvents}</option>{[...eventOptions].map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>}
   </div>
   {filtered.length===0?<p role="status">{t.empty}</p>:<ul className="wp-inbox-list">{filtered.map(n=><li key={n.id} className={"wp-inbox-card"+(!n.read?" wp-inbox-unread":"")}>
    <h3>{t.kinds[n.kind]}</h3><p className="wp-updates-event">{n.event[locale]} · {n.division[locale]}</p>
    <p className="wp-updates-auto"><time dateTime={n.occurredAt}>{format.format(new Date(n.occurredAt))}</time>{n.previous?" · "+t.previous:""} · {n.read?t.read:t.unread}</p>
    {!n.read&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>void load(n.id)}>{t.mark}</button>}
   </li>)}</ul>}
  </>}
 </section>;
}
