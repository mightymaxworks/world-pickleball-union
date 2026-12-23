import type {Metadata} from "next";
import type {CSSProperties} from "react";
import {courtCallLabels} from "@/lib/scheduling/court-call-language";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import {studioInstanceManifest} from "../../studio-brand";
import {CallLanguage,CallRehearsal} from "../call-controls";
import "../calls.css";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 return {title:courtCallLabels(parseWaypointLocale(lang)??"en").rehearsalTitle,robots:{index:false,follow:false}};
}
// No account, match data, scoring rights, or database connection. Only the
// fixed fictional fixture runs here. Audio is opt-in in the browser.
export default async function RehearsalPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams,brand=studioInstanceManifest()??WPU_INSTANCE,locale=parseWaypointLocale(lang)??brand.defaultLocale,t=courtCallLabels(locale);
 const style={"--call-primary":brand.theme.primary,"--call-on-primary":brandForeground(brand.theme.primary)} as CSSProperties;
 return <main className="wp-calls" lang={locale} style={style}><div className="wp-call-wrap">
  <header className="wp-call-header"><nav><span>{brand.displayName}</span><CallLanguage locale={locale} href="/event-studio/court-calls/rehearsal"/></nav><h1>{t.rehearsalTitle}</h1></header>
  <CallRehearsal locale={locale}/>
 </div></main>;
}
