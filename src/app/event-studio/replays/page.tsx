import {signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {replayDesk} from "@/lib/public-events/replay-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {notFound} from "next/navigation";
import ReplayDesk from "./replay-desk";
import "../court-calls/calls.css";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{event?:string;lang?:string}>}){
 const {event,lang}=await searchParams,account=await signedInAccount(),locale=parseWaypointLocale(lang)??"en";
 if(!account||!isEventId(event))notFound();
 const desk=await replayDesk(account,event,locale).catch(()=>null);
 if(!desk)notFound();
 return <ReplayDesk event={event} initial={desk} locale={locale}/>;
}