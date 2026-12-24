import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {issueVisualCall,organiserVisualCalls} from "@/lib/scheduling/event-call-pilot";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  const event=new URL(request.url).searchParams.get("event");
  if(!isEventId(event))return controlError(400,"invalid");
  return controlJson(await organiserVisualCalls(account,event));
 }catch{return controlError(503,"unavailable");}
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return controlError(403,"origin");
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  const body=await controlBody(request,1024);
  if(!body||!isEventId(body.event)||Object.keys(body).some(k=>!["event","code"].includes(k))||
    (body.code!==undefined&&(typeof body.code!=="string"||body.code.length>100||!body.code)))return controlError(400,"invalid");
  const result=await issueVisualCall(account,body.event,typeof body.code==="string"?body.code:undefined);
  return result.enabled?controlJson(result):controlError(404,"missing");
 }catch{return controlError(503,"unavailable");}
}
