import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId } from "@/lib/events/model";
import { parseScheduleBook } from "@/lib/scheduling/planner";
import { loadSchedule, saveSchedule, scheduleReady } from "@/lib/scheduling/service";

export const dynamic="force-dynamic";
const unavailable=()=>controlError(503,"Schedule planning is temporarily unavailable.");
const missing=()=>controlError(404,"Event not available in this workspace.");

export async function GET(request:Request) {
  try {
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to Event Studio.");
    const event=new URL(request.url).searchParams.get("event");
    if(!isEventId(event))return controlError(400,"Choose an event.");
    if(!await scheduleReady())return unavailable();
    const result=await loadSchedule(account,event);
    return result?controlJson(result):missing();
  }catch{return unavailable();}
}

export async function POST(request:Request) {
  if(!isSameOrigin(request))return controlError(403,"This request did not come from Event Studio.");
  try {
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to Event Studio.");
    const body=await controlBody(request,430_000);
    if(!body||!isEventId(body.event)||typeof body.revision!=="number"||!Number.isSafeInteger(body.revision)||body.revision<0)
      return controlError(400,"Select an event and schedule revision.");
    if(body.eventRevision!==undefined&&(typeof body.eventRevision!=="number"||!Number.isSafeInteger(body.eventRevision)||body.eventRevision<1))return controlError(400,"Choose a saved event revision.");
    const book=parseScheduleBook(body.book);
    if(!book)return controlError(400,"Check the scenario names, court hours, and division windows before saving.");
    if(!await scheduleReady())return unavailable();
    const result=await saveSchedule(account,body.event,body.revision,book,typeof body.eventRevision==="number"?body.eventRevision:null);
    if(result.status==="ok")return controlJson({revision:result.revision,book});
    if(result.status==="court-in-use")return controlError(409,"Keep courts with live bookings in the first venue plan. To rename a court with older bookings, re-save those bookings from the shared schedule first.");
    return result.status==="missing"?missing():controlError(409,"The event or its schedule changed after this was opened. Reload the event and review the latest draft before saving.");
  }catch{return unavailable();}
}
