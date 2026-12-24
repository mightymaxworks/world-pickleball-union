import {signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {mediaDesk} from "@/lib/public-events/media-coverage-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {notFound} from "next/navigation";
import MediaDesk from "./media-desk";
import "../court-calls/calls.css";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function MediaPage({searchParams}:{searchParams:Promise<{event?:string;lang?:string}>}){
 const {event,lang}=await searchParams,account=await signedInAccount();
 if(!account||!isEventId(event))notFound();
 const desk=await mediaDesk(account,event).catch(()=>null);
 if(!desk)notFound();
 return <MediaDesk event={event} initial={desk} locale={parseWaypointLocale(lang)??"en"}/>;
}
