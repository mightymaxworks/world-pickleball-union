"use client";
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {displayMatch,preferredDisplayDay,type DisplayFeed,type DisplayMatch} from "@/lib/public-events/display-feed";
import {displayLabels} from "@/lib/public-events/display-language";
import {formatWaypointDate} from "@/lib/waypoint/locale";

type Theme={primary:string;accent:string;link:string;foreground:string};
type Labels=ReturnType<typeof displayLabels>;
function MatchScore({match,t,hide,compact=false}:{match:DisplayMatch;t:Labels;hide:boolean;compact?:boolean}){
 const sides=match.teams??[t.teamA,t.teamB];
 return <div className={"wp-screen-match"+(compact?" wp-screen-match-compact":"")}>
  <div className="wp-screen-match-meta"><strong>{match.division}</strong><span>{match.time} · {match.code}</span>{match.detail&&<span>{match.detail}</span>}</div>
  <div className="wp-screen-score" aria-label={t.score}>
   {sides.map((side,i)=><div className="wp-screen-side" key={i}><strong>{side}</strong><span>{!hide&&match.serve===(i===0?"a":"b")?<span className="wp-screen-serve">{t.serve}</span>:null}<b data-score-side={i}>{!hide&&match.score?match.score[i]:"–"}</b></span></div>)}
  </div>
  {!hide&&match.score?<><p className="wp-screen-score-note">{t.unverified}</p>{!!match.games?.length&&<p className="wp-screen-score-note">{t.games}: {match.games.map(g=>g.join("–")).join(" / ")}</p>}</>:<p className="wp-screen-score-note">{hide?t.noConnection:t.awaiting}</p>}
 </div>;
}
export default function DisplayScreen({initial,theme,mode,code}:{initial:DisplayFeed;theme:Theme;mode:"overlay"|"screen";code?:string}){
 const [feed,setFeed]=useState(initial),[connection,setConnection]=useState(true),[refresh,setRefresh]=useState(0);
 const [day,setDay]=useState(preferredDisplayDay(initial.matches,initial.date)),[court,setCourt]=useState("");
 const [full,setFull]=useState(false),[fullError,setFullError]=useState(false);
 const root=useRef<HTMLElement>(null);
 const t=displayLabels(initial.locale);
 const callLabel=initial.locale==="zh-Hans"?"演练：请前往球场":"Rehearsal: report to court";
 const base="/events/"+encodeURIComponent(initial.slug);
 const endpoint=base+"/display/feed?"+new URLSearchParams({lang:initial.locale});
 const displayUrl=(lang=initial.locale,overlayCode?:string)=>base+"/display?"+new URLSearchParams({lang,...(overlayCode?{mode:"overlay",match:overlayCode}:{})});
 useEffect(()=>{
   let disposed=false,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
   async function poll(){
    controller=new AbortController();
    const request=controller,timeout=setTimeout(()=>request.abort(),10000);
    let delay=15000;
    try{
     const r=await fetch(endpoint,{cache:"no-store",signal:request.signal,credentials:"omit"});
     if(!r.ok)throw Error("feed unavailable");
     const value=await r.json() as DisplayFeed;
     if(value.version!==1||value.slug!==initial.slug||value.locale!==initial.locale||!Array.isArray(value.matches))throw Error("invalid feed");
     if(disposed)return;
     setFeed(value);setConnection(true);
     delay=value.calls?.length||value.matches.some(m=>m.status==="playing")?5000:15000;
    }catch{
     if(!disposed){setConnection(false);delay=10000;}
    }finally{
     clearTimeout(timeout);
     if(!disposed)timer=setTimeout(poll,delay);
    }
   }
   // An immediate read rechecks publication before a persistent screen starts.
   void poll();
   return ()=>{disposed=true;clearTimeout(timer);controller?.abort();};
 },[endpoint,initial.slug,initial.locale,refresh]);
 useEffect(()=>{
   const onChange=()=>setFull(!!document.fullscreenElement);
   document.addEventListener("fullscreenchange",onChange);
   return ()=>document.removeEventListener("fullscreenchange",onChange);
 },[]);
 async function toggleFull(){
  try{setFullError(false);
   if(document.fullscreenElement)await document.exitFullscreen();
   else if(root.current?.requestFullscreen)await root.current.requestFullscreen();
   else setFullError(true);
  }catch{setFullError(true);}
 }
 const style={"--screen-primary":theme.primary,"--screen-accent":theme.accent,"--screen-on-primary":theme.foreground} as CSSProperties;
 if(mode==="overlay"){
  const playing=displayMatch(feed.matches,code);
  return <main className="wp-display wp-display-overlay" lang={initial.locale} style={style} aria-label={t.overlay}>
   <div className="wp-overlay-card">
    <header><span>{feed.title}</span>{playing&&<strong>{playing.courtLabel}</strong>}</header>
    {connection&&playing?.status==="playing"?<MatchScore match={playing} t={t} hide={false} compact/>:<p role="status">{!connection?t.noConnection:!playing?t.noMatch:t.notPlaying}</p>}
   </div>
  </main>;
 }
 const days=[...new Set([day,feed.date,...feed.matches.map(m=>m.date)])].sort();
 const present=feed.matches.filter(m=>m.date===day);
 const courts=[...new Map(present.map(m=>[m.court,m.courtLabel])).entries()].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}));
 const selected=courts.some(([value])=>value===court)?court:"";
 const rows=present.filter(m=>!selected||m.court===selected);
 const byCourt=[...new Map(rows.map(m=>[m.court,m.courtLabel])).entries()].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}));
 const last=new Intl.DateTimeFormat(initial.locale,{timeZone:feed.timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(new Date(feed.generatedAt));
 return <main ref={root} className="wp-display wp-display-screen" lang={initial.locale} style={style}>
  <header className="wp-screen-header"><div><p>{t.screen}</p><h1>{feed.title}</h1></div><div className="wp-screen-status" data-online={connection} ><strong role="status">{connection?t.online:t.noConnection}</strong><span>{t.updated} {last}</span></div></header>
  <nav className="wp-screen-controls" aria-label={t.screen}>
   <a href={base+"#match-day"}>{t.back}</a>
   <label>{t.day}<select aria-label={t.day} value={day} onChange={e=>{setDay(e.target.value);setCourt("");}}>{days.map(d=><option key={d} value={d}>{formatWaypointDate(d,initial.locale)??d}</option>)}</select></label>
   <label>{t.court}<select aria-label={t.court} value={selected} onChange={e=>setCourt(e.target.value)}><option value="">{t.allCourts}</option>{courts.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label>{t.language}<select aria-label={t.language} value={initial.locale} onChange={e=>window.location.assign(displayUrl(e.target.value==="zh-Hans"?"zh-Hans":"en"))}><option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">简体中文</option></select></label>
   <button type="button" onClick={()=>setRefresh(n=>n+1)}>{t.refresh}</button>
   <button type="button" onClick={toggleFull}>{full?t.exit:t.fullscreen}</button>
  </nav>
  {fullError&&<p role="status">{t.fullscreenUnavailable}</p>}
  {!rows.length?<p className="wp-screen-empty">{t.noMatches}</p>:<div className="wp-screen-courts">{byCourt.map(([value,label])=>{
    const courtRows=rows.filter(m=>m.court===value),live=courtRows.filter(m=>m.status==="playing"),next=courtRows.filter(m=>m.status==="scheduled"),finished=courtRows.filter(m=>m.status==="complete");
    return <section className="wp-screen-court" key={value} aria-label={label}><header><h2>{label}</h2><span>{live.length?t.live:next.length?t.next:t.finished}</span></header>
     {live.map(m=><div key={m.code}><MatchScore match={m} t={t} hide={!connection}/>{connection&&<a className="wp-screen-overlay-link" href={displayUrl(initial.locale,m.code)} target="_blank" rel="noopener noreferrer">{t.openOverlay}</a>}</div>)}
     {connection&&feed.calls?.filter(c=>c.date===day&&c.court===value&&next.some(m=>m.code===c.code)).map(c=><div key={c.id} data-call-id={c.id} className="wp-screen-next" role="status"><h3>{callLabel}</h3><strong>{c.code}</strong><p>{label} · {c.time}</p></div>)}
     {connection&&next[0]&&<div className="wp-screen-next"><h3>{t.next}</h3><strong>{next[0].time} · {next[0].division}</strong>{next[0].teams&&<p>{next[0].teams.join(initial.locale==="zh-Hans"?" 对阵 ":" vs ")}</p>}<p>{next[0].detail?next[0].detail+" · ":""}{next[0].code}</p></div>}
     {!!finished.length&&<details className="wp-screen-finished"><summary>{t.finished} · {finished.length}</summary>{finished.map(m=><p key={m.code}>{m.time} · {m.division} · {m.code}</p>)}</details>}
    </section>;
   })}</div>}
 </main>;
}
