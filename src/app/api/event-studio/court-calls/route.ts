import {controlError,controlJson,signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {readCourtCallReview} from "@/lib/scheduling/court-call-service";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to Event Studio.");
    const params=new URL(request.url).searchParams,event=params.get("event"),locale=parseWaypointLocale(params.get("lang"));
    if(!isEventId(event)||!locale)return controlError(400,"Choose an event and display language.");
    const result=await readCourtCallReview(account,event,locale);
    return result?controlJson(result):controlError(404,"Event not available in this workspace.");
  }catch{return controlError(503,"Court call readiness is temporarily unavailable.");}
}
// No POST. In this release no actual PA dispatch or sporting write is possible.
