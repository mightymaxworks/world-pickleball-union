import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {mediaDesk,saveCourtMedia} from "@/lib/public-events/media-coverage-service";
import {parseStreamLink} from "@/lib/public-events/media-contract";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  const event=new URL(request.url).searchParams.get("event");
  if(!isEventId(event))return controlError(400,"invalid");
  const desk=await mediaDesk(account,event);
  return desk?controlJson(desk):controlError(404,"missing");
 }catch{return controlError(503,"unavailable");}
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return controlError(403,"origin");
 try{
  const account=await signedInAccount(),body=await controlBody(request,2048);
  if(!account)return controlError(401,"signin");
  if(!body||!isEventId(body.event)||typeof body.court!=="string"||body.court.length>100||
    typeof body.revision!=="number"||!Number.isSafeInteger(body.revision)||body.revision<0||
    typeof body.scheduleRevision!=="number"||!Number.isSafeInteger(body.scheduleRevision)||body.scheduleRevision<1||
    typeof body.published!=="boolean"||body.published&&body.rightsConfirmed!==true)return controlError(400,"invalid");
  const link=parseStreamLink(body.url);
  if(!link)return controlError(400,"link");
  if(!await mediaDesk(account,body.event))return controlError(404,"missing");
  return await saveCourtMedia(account,body.event,body.court,body.revision,body.scheduleRevision,link,body.published)?controlJson({ok:true}):controlError(409,"stale");
 }catch{return controlError(503,"unavailable");}
}
