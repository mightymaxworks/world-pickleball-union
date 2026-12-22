"use client";
import Link from "next/link";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {useLocalePreference} from "./studio-locale";
export default function StudioLanguage({instanceId,defaultLocale}:{instanceId:string;defaultLocale:WaypointLocale}){
 const {locale,ready,chooseLocale,messages:t}=useLocalePreference(instanceId,defaultLocale);
 return <><strong lang={locale}>{t.studio}</strong><Link className="es-passport" href="/workspaces" lang={locale}>{t.workspaces}</Link>
  <label lang={locale} style={{maxWidth:"100%",fontSize:".8rem"}}>{t.language}
    <select disabled={!ready} aria-label={t.language} value={locale} style={{minHeight:44,maxWidth:"100%"}} onChange={e=>chooseLocale(e.target.value)}>
      <option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">简体中文</option>
    </select>
  </label></>;
}

