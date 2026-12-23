import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {isNoticeId} from "@/lib/player-updates/inbox-model";
import {inboxReady,markInboxRead} from "@/lib/player-updates/inbox-source";
import {readInbox} from "@/lib/player-updates/inbox-service";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  // During an additive deployment, V15a stays operational without history.
  if(!await inboxReady())return controlJson({version:1,notices:[],unread:0});
  return controlJson(await readInbox(account));
 }catch{return controlError(503,"unavailable");}
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return controlError(403,"origin");
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  const body=await controlBody(request,1024);
  if(!body||Object.keys(body).length!==1||!isNoticeId(body.id))return controlError(400,"invalid");
  if(!await inboxReady())return controlError(503,"unavailable");
  if(!await markInboxRead(account,body.id))return controlError(404,"missing");
  return controlJson({ok:true});
 }catch{return controlError(503,"unavailable");}
}
