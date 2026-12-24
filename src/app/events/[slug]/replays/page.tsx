import {publicReplay} from "@/lib/public-events/replay-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {notFound} from "next/navigation";
import "../display/display.css";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{lang?:string}>}){
 const {slug}=await params,{lang}=await searchParams,locale=parseWaypointLocale(lang)??"en",zh=locale==="zh-Hans";
 const feed=await publicReplay(slug,locale).catch(()=>null);if(!feed)notFound();
 const base="/events/"+encodeURIComponent(slug);
 return <main className="wp-display wp-display-screen" lang={locale}><header className="wp-screen-header"><div><p>{zh?"比赛回放":"Match replays"}</p><h1>{feed.title}</h1></div></header><nav className="wp-screen-controls"><a href={base}>{zh?"返回赛事":"Back to event"}</a><a href={base+"/replays?lang="+(zh?"en":"zh-Hans")}>{zh?"English":"简体中文"}</a></nav><p>{zh?"录像由外部平台提供，不代表对比赛结果的额外认证。":"Recordings are provided by external platforms and do not independently certify match results."}</p><div className="wp-screen-courts">{feed.replays.map(r=><section className="wp-screen-court" key={r.code}><header><h2>{r.code}</h2></header><p>{r.division} · {r.date} · {r.courtLabel}</p><a className="wp-screen-overlay-link" href={r.url} target="_blank" rel="noopener noreferrer">{zh?"观看回放":"Watch replay"}</a></section>)}</div></main>;
}