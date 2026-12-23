import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {readDisplayFeed} from "@/lib/public-events/display-feed-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {publishedMatchCode} from "@/lib/tournaments/published-match-link";
import {studioInstanceManifest} from "../../../event-studio/studio-brand";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import DisplayScreen from "./display-screen";
import "./display.css";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 return {title:{absolute:parseWaypointLocale(lang)==="zh-Hans"?"赛场大屏":"Event live display"},robots:{index:false,follow:false}};
}
export default async function DisplayPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{lang?:string;mode?:string;match?:string}>}){
 const [{slug},query]=await Promise.all([params,searchParams]);
 const brand=studioInstanceManifest()??WPU_INSTANCE;
 const locale=parseWaypointLocale(query.lang)??brand.defaultLocale;
 const result=await readDisplayFeed(slug,locale);
 if(!result)notFound();
 return <DisplayScreen initial={result} theme={{...brand.theme,foreground:brandForeground(brand.theme.primary)}} mode={query.mode==="overlay"?"overlay":"screen"} code={publishedMatchCode(query.match)}/>;
}
