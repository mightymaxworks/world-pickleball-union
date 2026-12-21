"use client";
import {useCallback,useSyncExternalStore} from "react";
import Link from "next/link";
import {resolveWaypointLocale,type WaypointLocale} from "@/lib/waypoint/locale";
const messages={en:{studio:"Event Studio",workspaces:"Workspaces",language:"Language preference (preview)"},
 "zh-Hans":{studio:"赛事工作台",workspaces:"工作空间",language:"语言偏好（预览）"}} as const;
function subscribe(change:()=>void){
 window.addEventListener("storage",change);window.addEventListener("waypoint:locale",change);
 return ()=>{window.removeEventListener("storage",change);window.removeEventListener("waypoint:locale",change);};
}
export default function StudioLanguage({instanceId,defaultLocale}:{instanceId:string;defaultLocale:WaypointLocale}){
 const key="waypoint.locale."+instanceId;
 const snapshot=useCallback(()=>{try{return resolveWaypointLocale(localStorage.getItem(key),defaultLocale);}catch{return defaultLocale;}},[key,defaultLocale]);
 const server=useCallback(()=>defaultLocale,[defaultLocale]);
 const locale=useSyncExternalStore(subscribe,snapshot,server),t=messages[locale];
 return <><strong lang={locale}>{t.studio}</strong><Link className="es-passport" href="/workspaces" lang={locale}>{t.workspaces}</Link>
  <label lang={locale} style={{maxWidth:"100%",fontSize:".8rem"}}>{t.language}
    <select aria-label={t.language} value={locale} style={{minHeight:44,maxWidth:"100%"}} onChange={e=>{try{localStorage.setItem(key,e.target.value);window.dispatchEvent(new Event("waypoint:locale"));}catch{/* browser preference storage unavailable */}}}>
      <option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">简体中文</option>
    </select>
  </label></>;
}
