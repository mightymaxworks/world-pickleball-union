import type {Metadata} from "next";
import type {CSSProperties} from "react";
import Link from "next/link";
import {signedInAccount} from "@/lib/control/http";
import {listOrganisations} from "@/lib/events/service";
import {publicText} from "@/lib/waypoint/public-messages";
import {paLabels} from "@/lib/scheduling/pa-language";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import {studioInstanceManifest} from "../../studio-brand";
import {CallLanguage} from "../call-controls";
import PaPilotControls from "../pa-pilot-controls";
import "../calls.css";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams;return {title:paLabels(parseWaypointLocale(lang)??studioInstanceManifest()?.defaultLocale??"en").title,robots:{index:false,follow:false}};
}
export default async function PilotPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams,brand=studioInstanceManifest()??WPU_INSTANCE,locale=parseWaypointLocale(lang)??brand.defaultLocale,t=paLabels(locale);
 const account=await signedInAccount(),allowed=account&&(await listOrganisations(account)).length>0;
 const style={"--call-primary":brand.theme.primary,"--call-on-primary":brandForeground(brand.theme.primary)} as CSSProperties;
 return <main className="wp-calls" lang={locale} style={style}><div className="wp-call-wrap">
  <header className="wp-call-header"><nav><Link href={"/event-studio/court-calls/rehearsal?lang="+locale}>{t.back}</Link><CallLanguage locale={locale} href="/event-studio/court-calls/pilot"/></nav><h1>{t.title}</h1></header>
  {allowed?<PaPilotControls locale={locale}/>:<section className="wp-call-panel"><p>{t.unavailable}</p><Link href={"/event-studio?lang="+locale}>{locale==="zh-Hans"?"前往赛事工作台":"Open Event Studio"}</Link></section>}
  <aside className="wpu-platform-credit" aria-label={locale==="zh-Hans"?"平台信息":"Platform information"}><p>{publicText(locale,"Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.")}</p></aside>
 </div></main>;
}
