import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId, isEventSlug } from "@/lib/events/model";
import { addCommunityGuest, checkInCommunity, communityDesk, communityReady, registerCommunity, setCommunityOpen } from "@/lib/events/community-service";

export const dynamic="force-dynamic";

export async function GET(request:Request) {
  const id=new URL(request.url).searchParams.get("event");
  if(!isEventId(id))return controlError(400,"Choose an event.");
  try {
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to Event Studio.");
    if(!await communityReady())return controlError(404,"Event attendance is unavailable.");
    const desk=await communityDesk(id,account);
    return desk?controlJson(desk):controlError(404,"Event not available in your workspace.");
  } catch {
    return controlError(503,"Attendance is temporarily unavailable.");
  }
}

export async function POST(request:Request) {
  if(!isSameOrigin(request))return controlError(403,"Return to the event page and try again.");
  try {
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to continue.");
    if(!await communityReady())return controlError(404,"Event attendance is unavailable.");
    const body=await controlBody(request,4000);
    if(!body)return controlError(400,"Check the event details.");
    const name=typeof body.name==="string"?body.name.trim():"";
    const validName=!!name&&name.length<=100&&!/[\p{Cc}\p{Cf}]/u.test(name);
    if(body.action==="reserve"&&isEventSlug(body.slug)&&validName){
      const state=await registerCommunity(body.slug,account,name);
      if(!state)return controlError(404,"Event unavailable.");
      return state.booked?controlJson(state):controlError(409,state.total>=state.capacity?"This event is full.":"Registration is closed.");
    }
    const id=body.event;
    if(!isEventId(id))return controlError(400,"Choose an event.");
    if(!await communityDesk(id,account))return controlError(404,"Event not available in your workspace.");
    const applied=(body.action==="open"||body.action==="close")?await setCommunityOpen(id,account,body.action==="open"):
      body.action==="check-in"&&isEventId(body.attendee)?await checkInCommunity(id,account,body.attendee):
      body.action==="guest"&&validName&&isEventId(body.requestId)?await addCommunityGuest(id,account,name,body.requestId):false;
    if(!applied)return controlError(409,"No change saved. Check the current event settings and capacity.");
    const desk=await communityDesk(id,account);
    return desk?controlJson(desk):controlError(404,"Event not available in your workspace.");
  } catch {
    return controlError(503,"The attendance change could not be confirmed. Refresh before retrying.");
  }
}
