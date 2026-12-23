import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {executeVoiceProbe,probeState,validProbeBody} from "@/lib/scheduling/pa-voice-probe-service";
export const dynamic="force-dynamic";
export async function GET(){
  try{
    const status=await probeState(await signedInAccount());
    return status===null?controlError(404,"unavailable"):controlJson({status});
  }catch{return controlError(404,"unavailable");}
}
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"scope");
  try{
    if(!validProbeBody(await controlBody(request,128)))return controlError(400,"invalid");
    const account=await signedInAccount();
    if(await probeState(account)!=="ready")return controlError(404,"unavailable");
    const result=await executeVoiceProbe(account);
    if(!result)return controlError(409,"used");
    if(result.status==="audio")return new Response(result.bytes as BodyInit,{headers:{"Content-Type":"audio/mpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    return controlJson(result);
  }catch{return controlError(503,"unavailable");}
}
