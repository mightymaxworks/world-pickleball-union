"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {paLabels} from "@/lib/scheduling/pa-language";
import {paNaturalVoiceAvailable,paUnresolved,type PaAction,type PaMode,type PaSnapshot} from "@/lib/scheduling/pa-pilot";
import {announcementText,callVoices,type CallRow,type CallVoice} from "@/lib/scheduling/court-calls";
import {publicCourtName} from "@/lib/waypoint/public-messages";
import {timeText} from "@/lib/scheduling/planner";
import type {WaypointLocale} from "@/lib/waypoint/locale";

const api="/api/event-studio/court-calls/pilot";
type Claim={token:string;row:CallRow};
type Result={snapshot:PaSnapshot;claim?:Claim};
export default function PaPilotControls({locale}:{locale:WaypointLocale}){
 const t=paLabels(locale),[data,setData]=useState<PaSnapshot>(),[notice,setNotice]=useState(""),[working,setWorking]=useState(false),[connected,setConnected]=useState(false);
 const [voice,setVoice]=useState<CallVoice>(locale),[mode,setMode]=useState<PaMode>(locale==="en"?"natural":"visual");
 const state=useRef<PaSnapshot|undefined>(undefined),device=useRef(""),context=useRef<AudioContext|null>(null),alive=useRef(true),active=useRef(false),busy=useRef(false),polling=useRef(false);
 const source=useRef<AudioBufferSourceNode|null>(null),abort=useRef<AbortController|null>(null),localClaim=useRef<Claim|null>(null),[speaking,setSpeaking]=useState(false);
 const accept=useCallback((s:PaSnapshot)=>{
   if(!state.current||s.revision>=state.current.revision){state.current=s;if(alive.current)setData(s);}
 },[]);
 const read=useCallback(async()=>{
   const r=await fetch(api,{cache:"no-store",signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error("unavailable");
   const s=await r.json() as PaSnapshot;accept(s);return s;
 },[accept]);
 const send=useCallback(async(action:PaAction,signal?:AbortSignal)=>{
   const revision=state.current?.revision;if(revision===undefined)throw Error("unavailable");
   const r=await fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...action,revision}),signal:signal??AbortSignal.timeout(8000)});
   if(!r.ok)throw Error("request");
   if(action.action==="audio"){
     const next=Number(r.headers.get("X-PA-Revision"));
     if(!Number.isSafeInteger(next)||next!==revision+1)throw Error("stale");
     if(state.current?.revision===revision)accept({...state.current,revision:next});
     return await r.arrayBuffer();
   }
   const result=await r.json() as Result;accept(result.snapshot);return result;
 },[accept]);
 const quiet=useCallback(()=>{
   active.current=false;
   abort.current?.abort();abort.current=null;
   if(source.current){try{source.current.stop();}catch{}source.current=null;}
   if(alive.current){setConnected(false);setSpeaking(false);}
 },[]);
 const pauseServer=useCallback(async()=>{
   quiet();
   // Resolve the latest revision once. The pause is server-side and remains
   // available on any authorised device, even when the original tab is lost.
   for(let i=0;i<2;i++){try{await read();await send({action:"pause"});return;}catch{}}
   if(alive.current)setNotice(t.error);
 },[quiet,read,send,t.error]);
 const play=useCallback(async(buffer:AudioBuffer,signal:AbortSignal)=>{
   const ctx=context.current;
   if(!ctx||ctx.state!=="running"||signal.aborted||!active.current)throw Error("blocked");
   await new Promise<void>((resolve,reject)=>{
     const node=ctx.createBufferSource();source.current=node;node.buffer=buffer;node.connect(ctx.destination);
     const ended=()=>{signal.removeEventListener("abort",cancel);if(source.current===node)source.current=null;if(signal.aborted||!active.current)reject(Error("interrupted"));else resolve();};
     const cancel=()=>{try{node.stop();}catch{}reject(Error("interrupted"));};
     node.onended=ended;signal.addEventListener("abort",cancel,{once:true});node.start();
   });
 },[]);
 const deliver=useCallback(async(claim:Claim,snapshot:PaSnapshot)=>{
   const controller=new AbortController();abort.current=controller;localClaim.current=claim;
   const deviceId=device.current,proof={device:deviceId,token:claim.token};
   let guard:ReturnType<typeof setInterval>|undefined;
   try{
     const buffers:AudioBuffer[]=[];
     if(snapshot.mode==="natural"){
       if(!context.current||context.current.state!=="running")throw Error("audio suspended");
       for(const lang of callVoices(snapshot.voice)){
         if(!active.current||controller.signal.aborted)throw Error("interrupted");
         const bytes=await send({action:"audio",...proof,locale:lang},AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])) as ArrayBuffer;
         buffers.push(await context.current.decodeAudioData(bytes));
       }
     }
     if(!active.current||controller.signal.aborted)throw Error("interrupted");
     const remaining=(snapshot.leaseExpires??0)-Date.now(),duration=buffers.reduce((n,b)=>n+b.duration*1000,0);
     if(remaining<duration+3000)throw Error("lease too short");
     await send({action:"begin",...proof},AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]));
     if(!active.current||controller.signal.aborted)throw Error("interrupted");
     setSpeaking(true);
     // A remote pause or lost connection cancels current local output. A stale
     // terminal cannot report success after its lease becomes uncertain.
     guard=setInterval(()=>{void read().then(s=>{
       if(!s.armed||!s.pending||s.leaseStage!=="playing"||(s.leaseExpires??0)<=Date.now())controller.abort();
     }).catch(()=>controller.abort());},1500);
     for(const b of buffers)await play(b,controller.signal);
     if(controller.signal.aborted||!active.current)throw Error("interrupted");
     await send({action:"ack",...proof,outcome:snapshot.mode==="natural"?"spoken":"visual-only"});
   }catch{
     quiet();try{await read();await send({action:"ack",...proof,outcome:"interrupted"});}catch{/* expired or remotely paused; operator sees server status */}
     if(alive.current)setNotice(t.voiceError);
   }finally{clearInterval(guard);localClaim.current=null;abort.current=null;if(alive.current)setSpeaking(false);}
 },[play,quiet,read,send,t.voiceError]);
 const tick=useCallback(async()=>{
   if(busy.current||polling.current||document.hidden)return;polling.current=true;
   try{
     await read();
     if(busy.current||!state.current)return;const s=state.current;
     if(active.current&&!s.armed){quiet();return;}
     if(active.current&&s.armed&&!s.pending&&s.review.ready.length){
       busy.current=true;if(alive.current)setWorking(true);
       try{const result=await send({action:"claim",device:device.current}) as Result;
         if(result.claim)await deliver(result.claim,result.snapshot);
       }finally{busy.current=false;if(alive.current)setWorking(false);}
     }
   }catch{if(alive.current){if(active.current){quiet();setNotice(t.error);}else if(!state.current)setNotice(t.unavailable);}}
   finally{polling.current=false;}
 },[deliver,quiet,read,send,t.error,t.unavailable]);
 useEffect(()=>{
   alive.current=true;if(!device.current)device.current=crypto.randomUUID();
   const initial=setTimeout(()=>void tick(),0),timer=setInterval(()=>void tick(),1800);
   function hide(){if(document.hidden&&active.current)void pauseServer();}
   document.addEventListener("visibilitychange",hide);
   return()=>{alive.current=false;clearTimeout(initial);clearInterval(timer);document.removeEventListener("visibilitychange",hide);quiet();void context.current?.close().catch(()=>{});context.current=null;};
 },[pauseServer,quiet,tick]);
 async function connect(arm:boolean){
   if(working||busy.current||!state.current)return;
   if((arm?mode:state.current.mode)==="natural"&&!paNaturalVoiceAvailable(arm?voice:state.current.voice)){setNotice(t.naturalUnavailable);return;}
   setWorking(true);busy.current=true;setNotice("");
   try{
     const chosen=arm?mode:state.current.mode;
     if(chosen==="natural"){
       context.current??=new AudioContext();
       await context.current.resume();
       if(context.current.state!=="running")throw Error("audio suspended");
     }
     if(arm)await send({action:"arm",voice,mode});
     active.current=true;setConnected(true);
   }catch{quiet();setNotice(t.error);}
   finally{busy.current=false;setWorking(false);void tick();}
 }
 async function action(cmd:PaAction){
   if(busy.current||working)return;
   setNotice("");setWorking(true);busy.current=true;
   try{await send(cmd);}catch{setNotice(t.error);try{await read();}catch{}}
   finally{setWorking(false);busy.current=false;void tick();}
 }
 const chosenVoice=data?.armed?data.voice:voice;
 const chosenMode=data?.armed?data.mode:mode;
 const naturalUnavailable=!paNaturalVoiceAvailable(chosenVoice);
 const unsupported=chosenMode==="natural"&&naturalUnavailable;
 const unresolved=data?paUnresolved(data.history):[];
 const receipt=(status:string)=>status==="spoken"?t.spoken:status==="visual-only"?t.visualOnly:status==="interrupted"?t.interrupted:status==="retry-approved"?t.retryApproved:t.confirmed;
 return <>
  <section className="wp-call-panel"><p className="wp-call-tag">{t.noCalls}</p><p>{t.intro}</p>
   {!data?<p role="status">{notice||t.checking}</p>:<>
    <div className="wp-call-settings"><label className="wp-call-field">{t.voice}<select aria-label={t.voice} disabled={data.armed||working} value={data.armed?data.voice:voice} onChange={e=>{const v=e.target.value as CallVoice;setVoice(v);if(!paNaturalVoiceAvailable(v)&&mode==="natural")setMode("visual");}}><option value="en">{t.english}</option><option value="zh-Hans">{t.mandarin}</option><option value="both">{t.both}</option></select></label>
    <label className="wp-call-field">{t.output}<select aria-label={t.output} disabled={data.armed||working} value={data.armed?data.mode:mode} onChange={e=>setMode(e.target.value as PaMode)}><option value="natural" disabled={naturalUnavailable}>{t.natural}</option><option value="visual">{t.visual}</option></select></label></div>
    {naturalUnavailable&&<p className="wp-call-warning">{t.naturalUnavailable}</p>}
    <div className="wp-call-actions">
     {!data.armed?<button type="button" className="wp-call-primary" disabled={working||unsupported||unresolved.length>0||data.pending} onClick={()=>void connect(true)}>{t.start}</button>:
      <>{!connected&&<button type="button" className="wp-call-primary" disabled={working||unsupported} onClick={()=>void connect(false)}>{t.connect}</button>}<button type="button" className="wp-call-primary" onClick={()=>void pauseServer()}>{t.pause}</button></>}
     <button type="button" disabled={working||data.revision===0||data.armed||data.pending||unresolved.length>0} onClick={()=>void action({action:"reset"})}>{t.reset}</button>
     <button type="button" disabled={working} onClick={()=>void tick()}>{t.refresh}</button>
    </div>
    <p className="wp-call-state" role="status">{data.armed?t.armed:t.standby} · {connected?t.connected:t.disconnected}</p>
    {data.pending&&<p className="wp-call-warning">{speaking?t.playing:data.leaseStage==="preparing"?t.preparing:t.pending}</p>}
    <p>{t.speaker}</p>
   </>}
   {notice&&data&&<p className="wp-call-warning" role="alert">{notice}</p>}
  </section>
  {data&&<>
   <section className="wp-call-panel"><div className="wp-call-clock"><span>{t.clock}</span><strong>{timeText(data.clock.minute)}</strong></div>
    <p>{data.clock.courtOneFinished===undefined?t.occupied:t.finished} · DEMO-01</p>
    <div className="wp-call-actions"><button type="button" disabled={working||data.pending||data.clock.courtOneFinished!==undefined} onClick={()=>void action({action:"finish"})}>{t.finish}</button>
     <button type="button" disabled={working||data.pending||data.clock.minute>=640} onClick={()=>void action({action:"advance"})}>{t.advance}</button></div>
   </section>
   <div className="wp-call-columns">
    <section className="wp-call-panel"><h2>{t.ready}</h2>{data.review.ready.length?<ul className="wp-call-list">{data.review.ready.map(row=><li key={row.key}><strong>{row.code}</strong><span>{publicCourtName(locale,row.court)} · {row.time}</span></li>)}</ul>:<p>{t.waiting}</p>}</section>
    <section className="wp-call-panel"><h2>{t.log}</h2>{!data.history.length?<p>{t.none}</p>:<ol className="wp-call-history">{data.history.map((h,index)=><li key={h.key+":"+index} data-call-code={h.row.code} data-call-result={h.status}><div><strong>{h.row.code}</strong><span>{receipt(h.status)}</span></div><p>{announcementText(h.row,locale,true)}</p></li>)}</ol>}
     {unresolved.map(h=><div className="wp-call-warning" key={h.key}><strong>{h.row.code} · {t.unresolved}</strong><p>{t.noReplay}</p><div className="wp-call-actions"><button type="button" disabled={working} onClick={()=>void action({action:"resolve",key:h.key,retry:false})}>{t.heard}</button><button type="button" disabled={working} onClick={()=>void action({action:"resolve",key:h.key,retry:true})}>{t.retry}</button></div></div>)}
    </section>
   </div>
  </>}
 </>;
}
