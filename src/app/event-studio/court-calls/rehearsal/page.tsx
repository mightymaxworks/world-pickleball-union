import Link from "next/link";
import {paLabels} from "@/lib/scheduling/pa-language";
import type {Metadata} from "next";
import type {CSSProperties} from "react";
import {publicText} from "@/lib/waypoint/public-messages";
import {courtCallLabels} from "@/lib/scheduling/court-call-language";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import {studioInstanceManifest} from "../../studio-brand";
import {CallLanguage,CallRehearsal} from "../call-controls";
import "../calls.css";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 return {title:courtCallLabels(parseWaypointLocale(lang)??studioInstanceManifest()?.defaultLocale??"en").rehearsalTitle,robots:{index:false,follow:false}};
}
// No account, match data, scoring rights, or database connection. Only the
// fixed fictional fixture runs here. Audio is opt-in in the browser.
export default async function RehearsalPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams,brand=studioInstanceManifest()??WPU_INSTANCE,locale=parseWaypointLocale(lang)??brand.defaultLocale,t=courtCallLabels(locale);
 const style={"--call-primary":brand.theme.primary,"--call-on-primary":brandForeground(brand.theme.primary)} as CSSProperties;
 return <main className="wp-calls" lang={locale} style={style}><div className="wp-call-wrap">
  <header className="wp-call-header"><nav><span>{brand.displayName}</span><CallLanguage locale={locale} href="/event-studio/court-calls/rehearsal"/></nav><h1>{t.rehearsalTitle}</h1></header>
  <section className="wp-call-panel"><Link href={"/event-studio/court-calls/pilot?lang="+locale}>{paLabels(locale).title}</Link></section>
  <CallRehearsal locale={locale}/>
 <aside className="wpu-platform-credit" aria-label={locale==="zh-Hans"?"平台信息":"Platform information"}><p>{publicText(locale,"Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.")}</p></aside>
 </div></main>;
}
