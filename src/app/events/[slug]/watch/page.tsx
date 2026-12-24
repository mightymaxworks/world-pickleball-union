import {publicWatch} from "@/lib/public-events/media-coverage-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {notFound} from "next/navigation";
import WatchScreen from "./watch-screen";
import "../display/display.css";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function WatchPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{lang?:string}>}){
 const {slug}=await params,{lang}=await searchParams;
 const feed=await publicWatch(slug,parseWaypointLocale(lang)??"en").catch(()=>null);
 if(!feed)notFound();
 return <WatchScreen initial={feed}/>;
}
