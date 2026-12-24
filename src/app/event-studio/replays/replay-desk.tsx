"use client";
import {useState} from "react";
import Link from "next/link";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import type {ReplayDeskEntry} from "@/lib/public-events/replay-service";
import {parseReplayLink} from "@/lib/public-events/replay-contract";
type Desk={slug:string;scheduleRevision:number;entries:ReplayDeskEntry[]};
export default function ReplayDesk({event,initial,locale}:{event:string;initial:Desk;locale:WaypointLocale}){
 const zh=locale==="zh-Hans",t=zh?{title:"比赛回放",back:"返回球场直播",help:"仅适用于虚构演练赛事。回放必须对应已公开的完赛场次，并获得录制及公开分享许可。",empty:"暂无可添加回放的完赛场次。",link:"公开视频链接",rights:"我确认已获得所有必要的录制及公开分享许可。",publish:"发布回放",withdraw:"撤下回放",hidden:"未发布",published:"已发布",unavailable:"场次暂不可公开，仍可撤下回放。",error:"操作失败。请刷新并检查权限。",refresh:"刷新",view:"查看回放页面",language:"语言"}:{title:"Match replays",back:"Back to court streams",help:"Fictional rehearsals only. A replay must match a publicly visible completed match with permission to record and share footage.",empty:"No completed public matches to add replays to yet.",link:"Public replay link",rights:"I confirm all necessary recording and public-sharing permissions.",publish:"Publish replay",withdraw:"Withdraw replay",hidden:"Not published",published:"Published",unavailable:"Match unavailable publicly. You may still withdraw its replay.",error:"Could not save. Refresh and check your permission.",refresh:"Refresh",view:"View replays",language:"Language"};
 const [data,setData]=useState(initial),[drafts,setDrafts]=useState<Record<string,string>>({}),[rights,setRights]=useState<Record<string,boolean>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const endpoint="/api/event-studio/replays";
 async function refresh(){const r=await fetch(endpoint+"?"+new URLSearchParams({event,lang:locale}),{cache:"no-store"});if(!r.ok)throw Error("unavailable");setData(await r.json());setDrafts({});setRights({});}
 async function save(m:ReplayDeskEntry,published:boolean){
  if(busy)return;setBusy(true);setError(false);
  try{const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,code:m.code,revision:m.revision,scheduleRevision:data.scheduleRevision,url:published?(drafts[m.code]??m.url):m.url,published,rightsConfirmed:!!rights[m.code]})});if(!r.ok)throw Error("unavailable");await refresh();}catch{setError(true);}finally{setBusy(false);}
 }
 return <main className="wp-calls" lang={locale}><div className="wp-call-wrap"><header className="wp-call-header"><Link href={"/event-studio/media-coverage?"+new URLSearchParams({event,lang:locale})}>{t.back}</Link><h1>{t.title}</h1><p>{t.help}</p><label>{t.language}<select value={locale} onChange={e=>window.location.assign("?"+new URLSearchParams({event,lang:e.target.value}))}><option value="en">English</option><option value="zh-Hans">简体中文</option></select></label></header>
 <div className="wp-call-actions"><button type="button" disabled={busy} onClick={()=>void refresh().catch(()=>setError(true))}>{t.refresh}</button><Link href={"/events/"+encodeURIComponent(data.slug)+"/replays?lang="+locale}>{t.view}</Link></div>{error&&<p role="alert">{t.error}</p>}{!data.entries.length&&<p>{t.empty}</p>}
 {data.entries.map(m=><section className="wp-call-panel" key={m.code}><h2>{m.code}</h2><p>{m.division} · {m.date} · {m.courtLabel}</p><p>{m.published?t.published:t.hidden}</p>{!m.eligible?<p>{t.unavailable}</p>:<><label className="wp-call-field">{t.link}<input type="url" maxLength={240} value={drafts[m.code]??m.url} onChange={e=>setDrafts(old=>({...old,[m.code]:e.target.value}))}/></label><label><input type="checkbox" checked={!!rights[m.code]} onChange={e=>setRights(old=>({...old,[m.code]:e.target.checked}))}/>{t.rights}</label></>}
 <div className="wp-call-actions">{m.eligible&&<button type="button" disabled={busy||!rights[m.code]||!parseReplayLink(drafts[m.code]??m.url)} onClick={()=>void save(m,true)}>{t.publish}</button>}{m.published&&<button type="button" disabled={busy} onClick={()=>void save(m,false)}>{t.withdraw}</button>}</div></section>)}
 </div></main>;
}