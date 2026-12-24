"use client";
import Image from "next/image";
import Link from "next/link";
import ChampionshipWorkspace from "./workspace";
import {useLocalePreference} from "../studio-locale";
import type {WaypointInstanceManifest} from "@/lib/waypoint/instance-manifest";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {publicText} from "@/lib/waypoint/public-messages";
import type {Drill} from "@/lib/rehearsal/championship-drill";
export default function ChampionshipShell({brand,initialLocale,drill="championship"}:{brand:WaypointInstanceManifest;initialLocale:WaypointLocale;drill?:Drill}){
 const {locale,chooseLocale}=useLocalePreference(brand.instanceId,initialLocale),zh=locale==="zh-Hans";
 const home=zh?"返回首页":brand.displayName+" home";
 const footer=brand.instanceId==="world-pickleball-union"?publicText(locale,"Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved."):zh?"由 Waypoint 和 OurOwn 提供技术支持。":"Powered by Waypoint and OurOwn.";
 return <main className="es" lang={locale}>
 <header className="es-header" style={{flexWrap:"wrap"}}><Link href="/" aria-label={home}>{brand.logoPath?<Image width={126} height={42} alt={brand.displayName} src={brand.logoPath} unoptimized/>:brand.displayName}</Link>
 <strong>{drill==="match-day"?(zh?"仅供演练":"Practice only"):(zh?"赛事工作台":"Event Studio")}</strong>
 <label style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:".5rem",fontSize:".875rem"}}>{zh?"语言":"Language"}<select aria-label={zh?"语言":"Language"} style={{minHeight:44,maxWidth:"100%",color:"#172432"}} value={locale} onChange={e=>chooseLocale(e.target.value)}><option value="en">English</option><option value="zh-Hans">简体中文</option></select></label></header>
 <div className="es-shell"><ChampionshipWorkspace drill={drill} locale={locale}/></div><footer className="es-footer">{footer}</footer></main>;
}
