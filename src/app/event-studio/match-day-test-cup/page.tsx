import type {Metadata} from "next";
import ChampionshipShell from "../championship-rehearsal/shell";
import {studioInstanceManifest} from "../studio-brand";
import {WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import "../studio.css";
import "../connected.css";
import "../championship-rehearsal/workspace.css";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams,locale=parseWaypointLocale(lang)??studioInstanceManifest()?.defaultLocale??"en";
 return {title:locale==="zh-Hans"?"比赛日测试杯":"Match Day Test Cup | WPU Event Studio",robots:{index:false,follow:false}};
}
export default async function Page({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams,brand=studioInstanceManifest()??WPU_INSTANCE;
 return <ChampionshipShell brand={brand} initialLocale={parseWaypointLocale(lang)??brand.defaultLocale} drill="match-day"/>;
}
