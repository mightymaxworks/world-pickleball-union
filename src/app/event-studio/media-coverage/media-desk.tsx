"use client";
import {useState} from "react";
import Link from "next/link";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {publicCourtName} from "@/lib/waypoint/public-messages";
import type {MediaCourt} from "@/lib/public-events/media-coverage-service";
import {parseStreamLink} from "@/lib/public-events/media-contract";
type Desk={slug:string;scheduleRevision:number;courts:MediaCourt[]};
export default function MediaDesk({event,initial,locale}:{event:string;initial:Desk;locale:WaypointLocale}){
 const zh=locale==="zh-Hans",t=zh?{title:"球场直播",help:"演练赛事专用。每个直播链接绑定实际球场，而不是某一场比赛。仅接受公开观看链接，不接受推流密钥。",rights:"我确认已获得直播及公开分享所需许可。",save:"发布观看链接",hide:"取消发布",link:"公开观看链接",published:"已发布",hidden:"未发布",noCourts:"请先保存场馆球场。",error:"保存失败。请检查链接及权限，或刷新后重试。",replays:"比赛回放",watch:"查看直播页面",back:"返回赛事工作台",language:"语言",refresh:"刷新"}:{title:"Court streams",help:"Fictional rehearsal only. A viewing link belongs to a physical court, not an individual match. Public viewing links only; never paste an ingest key.",rights:"I confirm permission to stream and publicly share this footage.",save:"Publish viewing link",hide:"Unpublish",link:"Public viewing link",published:"Published",hidden:"Not published",noCourts:"Save the venue courts first.",error:"Could not save. Check the link and your permission, or refresh and retry.",replays:"Match replays",watch:"Open watch page",back:"Back to Event Studio",language:"Language",refresh:"Refresh"};
 const [data,setData]=useState(initial),[drafts,setDrafts]=useState<Record<string,string>>({}),[rights,setRights]=useState<Record<string,boolean>>({}),[busy,setBusy]=useState(""),[error,setError]=useState(false);
 const endpoint="/api/event-studio/media-coverage";
 async function refresh(){const r=await fetch(endpoint+"?"+new URLSearchParams({event}),{cache:"no-store"});if(!r.ok)throw Error("unavailable");setData(await r.json());setDrafts({});setRights({});}
 async function save(c:MediaCourt,published:boolean){
  if(busy)return;setBusy(c.id);setError(false);
  try{
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,court:c.id,revision:c.revision,scheduleRevision:data.scheduleRevision,url:published?(drafts[c.id]??c.url):c.url,published,rightsConfirmed:!!rights[c.id]})});
   if(!r.ok)throw Error("unavailable");await refresh();
  }catch{setError(true);}finally{setBusy("");}
 }
 return <main className="wp-calls" lang={locale}><div className="wp-call-wrap"><header className="wp-call-header"><Link href={"/event-studio?event="+encodeURIComponent(event)}>{t.back}</Link><h1>{t.title}</h1><p>{t.help}</p><label>{t.language}<select value={locale} onChange={e=>window.location.assign("?"+new URLSearchParams({event,lang:e.target.value}))}><option value="en">English</option><option value="zh-Hans">简体中文</option></select></label></header>
 <div className="wp-call-actions"><button type="button" disabled={!!busy} onClick={()=>void refresh().catch(()=>setError(true))}>{t.refresh}</button><Link href={"/events/"+encodeURIComponent(data.slug)+"/watch?lang="+locale}>{t.watch}</Link><Link href={"/event-studio/replays?"+new URLSearchParams({event,lang:locale})}>{t.replays}</Link></div>
 {error&&<p role="alert" className="wp-call-warning">{t.error}</p>}
 {!data.courts.length&&<p>{t.noCourts}</p>}
 {data.courts.map(c=><section className="wp-call-panel" key={c.id}><h2>{publicCourtName(locale,c.name)}</h2><p>{c.published?t.published:t.hidden}</p>
 <label className="wp-call-field">{t.link}<input type="url" maxLength={240} value={drafts[c.id]??c.url} onChange={e=>setDrafts(old=>({...old,[c.id]:e.target.value}))}/></label>
 <label><input type="checkbox" checked={!!rights[c.id]} onChange={e=>setRights(old=>({...old,[c.id]:e.target.checked}))}/> {t.rights}</label>
 <div className="wp-call-actions"><button type="button" className="wp-call-primary" disabled={!!busy||!rights[c.id]||!parseStreamLink(drafts[c.id]??c.url)} onClick={()=>void save(c,true)}>{t.save}</button>{c.published&&<button type="button" disabled={!!busy} onClick={()=>void save(c,false)}>{t.hide}</button>}</div>
 </section>)}</div></main>;
}
