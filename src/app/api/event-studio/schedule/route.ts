import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import { isEventId } from "@/lib/events/model";
import { getEvent, getPublicEvent } from "@/lib/events/service";
import { eventScheduleBoard } from "@/lib/tournaments/service";
import { parseScheduleBook, programmeWindows, type SchedulePublication } from "@/lib/scheduling/planner";
import { loadSchedule, saveSchedule, scheduleReady } from "@/lib/scheduling/service";

export const dynamic="force-dynamic";
const unavailable=()=>controlError(503,"Schedule planning is temporarily unavailable.");
const missing=()=>controlError(404,"Event not available in this workspace.");

export async function GET(request:Request) {
  try {
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to Event Studio.");
    const params=new URL(request.url).searchParams;
    const event=params.get("event");
    if(!isEventId(event))return controlError(400,"Choose an event.");
    if(!await scheduleReady())return unavailable();
    const result=await loadSchedule(account,event);
    if(!result)return missing();
    if(params.get("view")==="publication"){
      if(!isManagedPilotEvent(event))return missing();
      const record=await getEvent(account,event);
      const publicEvent=record&&await getPublicEvent(record.slug);
      const divisions=publicEvent?.programme.divisions??[];
      const names=new Map(divisions.map(d=>[d.id,d.name]));
      return controlJson({revision:result.revision,stage:result.book.publication?.stage,
        windows:programmeWindows(result.book.plans[0],divisions).map(w=>({...w,name:names.get(w.division)}))});
    }
    return controlJson(result);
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
    if(body.action==="publish-programme"||body.action==="publish-fixtures"){
      if(!isManagedPilotEvent(body.event))return missing();
      if(!await scheduleReady())return unavailable();
      const event=await getEvent(account,body.event);
      if(!event)return missing();
      const [workspace,publicEvent]=await Promise.all([loadSchedule(account,body.event),getPublicEvent(event.slug)]);
      if(!publicEvent||!workspace?.revision)return controlError(422,"Publish the event page and save venue courts first.");
      if(body.revision!==workspace.revision)return controlError(409,"The schedule changed. Review the latest version before publishing.");
      const plan=workspace.book.plans[0];
      const stage:SchedulePublication["stage"]=body.action==="publish-programme"?"programme":"fixtures";
      const windows=programmeWindows(plan,publicEvent.programme.divisions);
      if(stage==="programme"){
        if(workspace.book.publication?.stage==="fixtures"||!workspace.book.publication&&
          (await eventScheduleBoard(account,body.event,true,true)).matches.some(m=>m.court&&m.time))
          return controlError(409,"Detailed fixtures are already public.");
        if(!windows.length)return controlError(422,"Add opening hours before publishing the programme.");
      }else{
        const board=await eventScheduleBoard(account,body.event,true,true);
        if(!board.matches.some(m=>m.court&&m.time))return controlError(422,"Assign at least one match before publishing fixtures.");
        if(!board.publicationBasis||board.publicationBasis!==body.basis)return controlError(409,"Court bookings changed. Review the latest fixtures before publishing.");
      }
      const book={...workspace.book,publication:{stage,windows:stage==="programme"?windows:workspace.book.publication?.windows??[]}};
      const result=await saveSchedule(account,body.event,body.revision,book,event.revision);
      return result.status==="ok"?controlJson({revision:result.revision,book}):
        controlError(409,"The event or schedule changed. Review the latest version before publishing.");
    }
    const book=parseScheduleBook(body.book);
    if(!book)return controlError(400,"Check the scenario names, court hours, and division windows before saving.");
    if(!await scheduleReady())return unavailable();
    // A venue save cannot change an existing publication.
    const previous=await loadSchedule(account,body.event);
    if(!previous)return missing();
    const startPrivate=!previous.book.publication&&isManagedPilotEvent(body.event)&&body.privateFixtures===true&&previous.revision===0&&
      !(await eventScheduleBoard(account,body.event,true,true)).matches.some(m=>m.court&&m.time);
    const publication=previous.book.publication??(startPrivate?{stage:"private" as const,windows:[]}:undefined);
    const savedBook={plans:book.plans,...(publication?{publication}:{})};
    const result=await saveSchedule(account,body.event,body.revision,savedBook,typeof body.eventRevision==="number"?body.eventRevision:null);
    if(result.status==="ok")return controlJson({revision:result.revision,book:savedBook});
    if(result.status==="court-in-use")return controlError(409,"Keep courts with live bookings in the first venue plan. To rename a court with older bookings, re-save those bookings from the shared schedule first.");
    return result.status==="missing"?missing():controlError(409,"The event or its schedule changed after this was opened. Reload the event and review the latest draft before saving.");
  }catch{return unavailable();}
}
