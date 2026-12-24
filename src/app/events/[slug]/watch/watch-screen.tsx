"use client";
import {useEffect,useState} from "react";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import type {WatchCourt} from "@/lib/public-events/media-contract";
type Feed={title:string;slug:string;locale:WaypointLocale;courts:WatchCourt[]};
export default function WatchScreen({initial}:{initial:Feed}){
 const [feed,setFeed]=useState(initial),[online,setOnline]=useState(true),zh=initial.locale==="zh-Hans";
 const base="/events/"+encodeURIComponent(initial.slug),endpoint=base+"/watch/feed?lang="+initial.locale;
 const t=zh?{title:"观看比赛",back:"返回赛事",watch:"打开直播",overlay:"打开比分画面",playing:"比赛中",next:"待开始",offline:"直播列表暂不可用，请稍后重试。",empty:"暂无场地直播。",note:"比分来自裁判，外部视频可能有延迟。",language:"语言"}:{title:"Watch matches",back:"Back to event",watch:"Open stream",overlay:"Open score overlay",playing:"In play",next:"Upcoming",offline:"Stream list unavailable. Please try again.",empty:"No court streams available.",note:"Scores come from officials. External video may be delayed.",language:"Language"};
 useEffect(()=>{
  let disposed=false,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
  async function poll(){
   const request=new AbortController();controller=request;const deadline=setTimeout(()=>request.abort(),8000);
   try{
    const r=await fetch(endpoint,{cache:"no-store",credentials:"omit",signal:request.signal});
    if(!r.ok)throw Error("unavailable");
    const next=await r.json() as Feed;
    if(next.slug!==initial.slug||next.locale!==initial.locale||!Array.isArray(next.courts))throw Error("unavailable");
    if(!disposed){setFeed(next);setOnline(true);}
   }catch{if(!disposed)setOnline(false);}
   finally{clearTimeout(deadline);if(!disposed)timer=setTimeout(poll,5000);}
  }
  const first=setTimeout(poll,0);return()=>{disposed=true;clearTimeout(first);clearTimeout(timer);controller?.abort();};
 },[endpoint,initial.slug,initial.locale]);
 return <main className="wp-display wp-display-screen" lang={initial.locale}>
 <header className="wp-screen-header"><div><p>{t.title}</p><h1>{feed.title}</h1></div></header><nav className="wp-screen-controls"><a href={base}>{t.back}</a><label>{t.language}<select value={initial.locale} onChange={e=>window.location.assign(base+"/watch?lang="+e.target.value)}><option value="en">English</option><option value="zh-Hans">简体中文</option></select></label></nav>
 <p>{t.note}</p>{!online?<p role="status">{t.offline}</p>:!feed.courts.length?<p>{t.empty}</p>:<div className="wp-screen-courts">{feed.courts.map(c=><section className="wp-screen-court" key={c.court}><header><h2>{c.courtLabel}</h2></header><div className="wp-screen-next"><a className="wp-screen-overlay-link" href={c.url} target="_blank" rel="noopener noreferrer">{t.watch} · {c.provider==="youtube"?"YouTube":c.provider==="bilibili"?(zh?"哔哩哔哩":"Bilibili"):"Twitch"}</a></div>
 {c.matches.filter(m=>m.status==="playing").concat(c.matches.filter(m=>m.status==="scheduled").slice(0,1)).map(m=><div className="wp-screen-next" key={m.code}><strong>{m.status==="playing"?t.playing:t.next} · {m.code}</strong><p>{m.division} · {m.time}</p>{m.teams&&<p>{m.teams.join(zh?" 对阵 ":" vs ")}</p>}{m.status==="playing"&&m.score&&<h3>{m.score.join(" – ")}</h3>}<a className="wp-screen-overlay-link" href={base+"/display?"+new URLSearchParams({lang:initial.locale,mode:"overlay",match:m.code})}>{t.overlay}</a></div>)}
 </section>)}</div>}</main>;
}
