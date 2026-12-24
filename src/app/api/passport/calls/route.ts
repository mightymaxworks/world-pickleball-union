import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {acknowledgeVisualCall,playerVisualCalls} from "@/lib/scheduling/event-call-pilot";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  return controlJson({calls:await playerVisualCalls(account)});
 }catch{return controlError(503,"unavailable");}
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return controlError(403,"origin");
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  const body=await controlBody(request,512);
  if(!body||Object.keys(body).length!==1||typeof body.id!=="string"||!/^[a-f0-9]{32}$/.test(body.id))return controlError(400,"invalid");
  return await acknowledgeVisualCall(account,body.id)?controlJson({ok:true}):controlError(404,"missing");
 }catch{return controlError(503,"unavailable");}
}
