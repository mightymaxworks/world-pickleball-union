import type {Metadata} from "next";
import {notFound} from "next/navigation";
import Link from "next/link";
import type {CSSProperties} from "react";
import {signedInAccount} from "@/lib/control/http";
import {mediaDesk} from "@/lib/public-events/media-coverage-service";
import {getEvent} from "@/lib/events/service";
import {isEventId} from "@/lib/events/model";
import {publicText} from "@/lib/waypoint/public-messages";
import {courtCallLabels} from "@/lib/scheduling/court-call-language";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import {studioInstanceManifest} from "../studio-brand";
import {CallLanguage,LiveCallReviewView} from "./call-controls";
import "./calls.css";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 return {title:courtCallLabels(parseWaypointLocale(lang)??studioInstanceManifest()?.defaultLocale??"en").title,robots:{index:false,follow:false}};
}
export default async function CallsPage({searchParams}:{searchParams:Promise<{event?:string;lang?:string}>}){
 const {event,lang}=await searchParams,account=await signedInAccount();
 if(!account||!isEventId(event)||!await getEvent(account,event))notFound();
 const brand=studioInstanceManifest()??WPU_INSTANCE,locale=parseWaypointLocale(lang)??brand.defaultLocale,t=courtCallLabels(locale);
 const href="/event-studio/court-calls?event="+encodeURIComponent(event);
 const media=await mediaDesk(account,event).catch(()=>null);
 const style={"--call-primary":brand.theme.primary,"--call-on-primary":brandForeground(brand.theme.primary)} as CSSProperties;
 return <main className="wp-calls" lang={locale} style={style}><div className="wp-call-wrap">
  <header className="wp-call-header"><nav><Link href={"/event-studio?event="+event+"&step=live&view=courts&lang="+locale}>{t.back}</Link><CallLanguage locale={locale} href={href}/></nav><h1>{t.title}</h1>
  <Link href={"/event-studio/court-calls/rehearsal?lang="+locale}>{t.rehearsalLink}</Link></header>
  {media&&<p><Link href={"/event-studio/media-coverage?"+new URLSearchParams({event,lang:locale})}>{locale==="zh-Hans"?"管理球场直播":"Manage court streams"}</Link></p>}
  <LiveCallReviewView event={event} locale={locale}/>
 <aside className="wpu-platform-credit" aria-label={locale==="zh-Hans"?"平台信息":"Platform information"}><p>{publicText(locale,"Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.")}</p></aside>
 </div></main>;
}
