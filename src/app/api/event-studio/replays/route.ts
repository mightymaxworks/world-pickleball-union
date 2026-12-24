import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import {publishedMatchCode} from "@/lib/tournaments/published-match-link";
import {parseReplayLink} from "@/lib/public-events/replay-contract";
import {replayDesk,saveReplay} from "@/lib/public-events/replay-service";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{const account=await signedInAccount();if(!account)return controlError(401,"signin");
 const q=new URL(request.url).searchParams,event=q.get("event");if(!isEventId(event))return controlError(400,"invalid");
 const desk=await replayDesk(account,event,parseWaypointLocale(q.get("lang"))??"en");
 return desk?controlJson(desk):controlError(404,"missing");
 }catch{return controlError(503,"unavailable");}
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return controlError(403,"origin");
 try{const account=await signedInAccount(),body=await controlBody(request,2048);
 if(!account)return controlError(401,"signin");
 if(!body||!isEventId(body.event)||typeof body.revision!=="number"||!Number.isSafeInteger(body.revision)||body.revision<0||typeof body.scheduleRevision!=="number"||!Number.isSafeInteger(body.scheduleRevision)||body.scheduleRevision<0||typeof body.published!=="boolean"||(body.published&&body.scheduleRevision<1)||(body.published&&body.rightsConfirmed!==true))return controlError(400,"invalid");
 const code=publishedMatchCode(body.code),link=parseReplayLink(body.url);
 if(!code||!link)return controlError(400,"invalid");
 if(!await replayDesk(account,body.event,"en"))return controlError(404,"missing");
 return await saveReplay(account,body.event,code,body.revision,body.scheduleRevision,link,body.published)?controlJson({ok:true}):controlError(409,"stale");
 }catch{return controlError(503,"unavailable");}
}