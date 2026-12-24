"use client";
import EventCallPilot from "./event-call-pilot";
import {useCallback,useEffect,useRef,useState} from "react";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {publicCourtName} from "@/lib/waypoint/public-messages";
import {announcementText,callVoices,nextCourtCall,type CallReceipt,type CallReview,type CallRow,type CallVoice} from "@/lib/scheduling/court-calls";
import {courtCallLabels} from "@/lib/scheduling/court-call-language";
import {initialRehearsal,rehearsalReview,type RehearsalState} from "@/lib/scheduling/court-call-rehearsal";
import {timeText} from "@/lib/scheduling/planner";
import type {LiveCallReview} from "@/lib/scheduling/court-call-service";

const labels=courtCallLabels;
export function CallLanguage({locale,href}:{locale:WaypointLocale;href:string}){
 const t=labels(locale);
 return <label className="wp-call-field">{t.language}<select aria-label={t.language} value={locale}
  onChange={e=>window.location.assign(href+(href.includes("?")?"&":"?")+"lang="+e.target.value)}>
  <option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">简体中文</option>
 </select></label>;
}
function CallRows({review,locale,receipts=[]}:{review:CallReview;locale:WaypointLocale;receipts?:CallReceipt[]}){
 const t=labels(locale);
 const rows=review.ready.filter(m=>!receipts.some(r=>r.key===m.key));
 return <section className="wp-call-panel"><h2>{t.ready}</h2>
  {rows.length?<ul className="wp-call-list">{rows.map(row=><li key={row.key}><strong>{row.code}</strong><span>{publicCourtName(locale,row.court)} · {row.time}</span></li>)}</ul>:<p>{t.empty}</p>}
  {Object.entries(review.waiting).some(([,n])=>n>0)&&<details><summary>{t.waiting}</summary><ul className="wp-call-reasons">{Object.entries(review.waiting).filter(([,n])=>n>0).map(([key,count])=><li key={key}>{t[key as keyof CallReview["waiting"]]} · {count}</li>)}</ul></details>}
 </section>;
}
type History=CallReceipt&{row:CallRow;messages:string[]};
type Playback={token:number;row:CallRow;messages:string[];timer?:ReturnType<typeof setTimeout>};
export function CallRehearsal({locale}:{locale:WaypointLocale}){
 const t=labels(locale);
 const [state,setState]=useState<RehearsalState>(initialRehearsal),[voice,setVoice]=useState<CallVoice>(locale),[sound,setSound]=useState(true);
 const [running,setRunning]=useState(false),[active,setActive]=useState<string>(),[history,setHistory]=useState<History[]>([]),[notice,setNotice]=useState("");
 const play=useRef<Playback|null>(null),sequence=useRef(0),alive=useRef(true);
 const review=rehearsalReview(state);
 const stop=useCallback((record:boolean)=>{
   const current=play.current;if(!current)return;
   play.current=null;sequence.current++;clearTimeout(current.timer);
   if(typeof window!=="undefined"&&"speechSynthesis" in window)window.speechSynthesis.cancel();
   if(record&&alive.current){setActive(undefined);setHistory(old=>[...old,{key:current.row.key,row:current.row,messages:current.messages,status:"interrupted"}]);}
 },[]);
 useEffect(()=>{
   alive.current=true;
   const hidden=()=>{if(document.hidden){setRunning(false);stop(true);}};
   document.addEventListener("visibilitychange",hidden);
   return ()=>{alive.current=false;stop(false);document.removeEventListener("visibilitychange",hidden);};
 },[stop]);
 const speak=useCallback((row:CallRow)=>{
   if(play.current||!alive.current)return;
   const langs=callVoices(voice),messages=langs.map(l=>announcementText(row,l,true));
   const done=(status:CallReceipt["status"])=>{setHistory(old=>[...old,{key:row.key,row,messages,status}]);setActive(undefined);};
   if(!sound){done("visual-only");return;}
   const synthesizer=typeof window!=="undefined"&&"speechSynthesis" in window?window.speechSynthesis:undefined;
   const available=synthesizer?.getVoices()??[];
   // Don't fall back to an arbitrary installed voice, especially not an English
   // voice trying to read Mandarin. A missing voice is explicitly visual-only.
   const matching=langs.map(l=>available.find(v=>l==="en"?/^en(?:[-_]|$)/i.test(v.lang):/^(?:zh[-_](?:cn|sg|tw|hans|hant)|cmn)(?:[-_]|$)/i.test(v.lang)&&!/(?:[-_])(?:hk|mo|yue)(?:[-_]|$)/i.test(v.lang)));
   if(!synthesizer||typeof SpeechSynthesisUtterance!=="function"||matching.some(v=>!v)){
     setNotice(labels(locale).voiceMissing);done("visual-only");return;
   }
   const token=++sequence.current;
   play.current={token,row,messages};setActive(row.key);setNotice("");
   const fail=()=>{if(play.current?.token!==token)return;stop(true);setRunning(false);setNotice(labels(locale).soundError);};
   function next(index:number){
     if(play.current?.token!==token||!alive.current)return;
     clearTimeout(play.current.timer);
     if(index===messages.length){play.current=null;done("spoken");return;}
     const utterance=new SpeechSynthesisUtterance(messages[index]);
     utterance.voice=matching[index]!;utterance.lang=matching[index]!.lang;utterance.rate=.9;
     utterance.onend=()=>next(index+1);utterance.onerror=fail;
     play.current.timer=setTimeout(fail,30000);
     try{synthesizer!.speak(utterance);}catch{fail();}
   }
   next(0);
 },[locale,voice,sound,stop]);
 useEffect(()=>{
   if(!running||active||document.hidden||play.current)return;
   const next=nextCourtCall(review.ready,history);
   if(next){const timer=setTimeout(()=>{if(!document.hidden)speak(next);},0);return ()=>clearTimeout(timer);}
 },[running,active,history,review.ready,speak]);
 function start(){
   setNotice("");setRunning(true);
   // The first audio request is made from the operator's actual gesture.
   const first=nextCourtCall(review.ready,history);
   if(first)speak(first);
 }
 function reset(){setRunning(false);stop(false);setActive(undefined);setHistory([]);setNotice("");setState(initialRehearsal);}
 return <>
  <section className="wp-call-panel wp-call-rehearsal-head"><p className="wp-call-tag">{t.fictional}</p><p>{t.rehearsalHelp}</p>
   <div className="wp-call-settings">
    <label className="wp-call-field">{t.voice}<select aria-label={t.voice} value={voice} disabled={running||!!active} onChange={e=>setVoice(e.target.value as CallVoice)}>
      <option value="en">{t.english}</option><option value="zh-Hans">{t.mandarin}</option><option value="both">{t.both}</option>
    </select></label>
    <label className="wp-call-field">{t.sound}<select aria-label={t.sound} value={sound?"audio":"visual"} disabled={running||!!active} onChange={e=>setSound(e.target.value==="audio")}><option value="audio">{t.sound}</option><option value="visual">{t.visual}</option></select></label>
   </div>
   <div className="wp-call-actions">
    {running?<button className="wp-call-primary" type="button" onClick={()=>{setRunning(false);stop(true);}}>{t.pause}</button>:
      <button className="wp-call-primary" type="button" disabled={!!active} onClick={start}>{t.start}</button>}
    <button type="button" onClick={reset}>{t.reset}</button>
   </div>
   <p role="status" className="wp-call-state">{running?t.running:t.paused}{active?" · "+t.nowSpeaking:""}</p>
   {notice&&<p role="alert" className="wp-call-warning">{notice}</p>}
  </section>
  <section className="wp-call-panel"><div className="wp-call-clock"><span>{t.clock}</span><strong>{timeText(state.minute)}</strong></div>
   <div className="wp-call-courts">
    <div><strong>{t.courtOne}</strong><span>{state.courtOneFinished===undefined?t.playing:t.finished} · DEMO-01</span></div>
    <div><strong>{t.courtTwo}</strong><span>DEMO-02</span></div>
   </div>
   <div className="wp-call-actions"><button type="button" disabled={state.courtOneFinished!==undefined} onClick={()=>setState(s=>({...s,courtOneFinished:s.minute}))}>{t.finish}</button>
    <button type="button" disabled={state.minute>=9*60+100} onClick={()=>setState(s=>({...s,minute:s.minute+10}))}>{t.advance}</button></div>
   <p>{t.readyNext}</p>
  </section>
  <div className="wp-call-columns">
   <CallRows review={review} locale={locale} receipts={history}/>
   <section className="wp-call-panel"><h2>{t.log}</h2>
    {active&&<p aria-live="polite">{t.nowSpeaking}</p>}
    {!history.length?<p>{t.noHistory}</p>:<ol className="wp-call-history">{history.map((h,i)=><li key={h.key+":"+i} data-call-code={h.row.code} data-call-result={h.status}>
      <div><strong>{h.row.code}</strong><span>{h.status==="spoken"?t.spoken:h.status==="visual-only"?t.visualOnly:t.interrupted}</span></div>
      {h.messages.map((message,j)=><p key={j}>{message}</p>)}
      {!running&&!active&&<button type="button" onClick={()=>speak(h.row)}>{t.repeat}</button>}
    </li>)}</ol>}
    <p className="wp-call-note">{t.repeatNote}</p>
   </section>
  </div>
 </>;
}
export function LiveCallReviewView({event,locale}:{event:string;locale:WaypointLocale}){
 const t=labels(locale),[data,setData]=useState<LiveCallReview>(),[failed,setFailed]=useState(false),[refresh,setRefresh]=useState(0),[loading,setLoading]=useState(true);
 useEffect(()=>{
   let disposed=false,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
   async function load(){
     if(document.hidden)return;
     controller?.abort();const request=new AbortController();controller=request;
     setLoading(true);setData(undefined);setFailed(false);
     const deadline=setTimeout(()=>request.abort(),10000);
     try{
       const r=await fetch("/api/event-studio/court-calls?"+new URLSearchParams({event,lang:locale}),{cache:"no-store",signal:request.signal});
       if(!r.ok)throw Error("unavailable");
       const review=await r.json() as LiveCallReview;
       if(!disposed&&request===controller){setData(review);setFailed(false);}
     }catch{if(!disposed&&request===controller){setData(undefined);setFailed(true);}}
     finally{clearTimeout(deadline);if(!disposed&&request===controller){setLoading(false);if(!document.hidden)timer=setTimeout(load,20000);}}
   }
   function visible(){clearTimeout(timer);if(document.hidden){controller?.abort();setData(undefined);}else void load();}
   document.addEventListener("visibilitychange",visible);void load();
   return ()=>{disposed=true;clearTimeout(timer);controller?.abort();document.removeEventListener("visibilitychange",visible);};
 },[event,locale,refresh]);
 return <>
   <section className="wp-call-panel"><h2>{t.privateTitle}</h2><p>{t.privateHelp}</p><p className="wp-call-warning">{t.noLive}</p>
     <button type="button" disabled={loading} onClick={()=>setRefresh(n=>n+1)}>{t.refresh}</button>
     {loading?<p role="status">{t.checking}</p>:failed||!data?<p role="status">{t.unavailable}</p>:
       <><h3>{data.title}</h3><p>{t.status}: {new Intl.DateTimeFormat(locale,{timeZone:data.timezone,dateStyle:"medium",timeStyle:"short"}).format(new Date(data.checkedAt))}</p>
       {data.status!=="ready"&&<p role="status">{t[data.status]}</p>}</>}
   </section>
   {data?.status==="ready"&&<CallRows review={data} locale={locale}/>}
   <EventCallPilot key={event} event={event} locale={locale}/>
 </>;
}
