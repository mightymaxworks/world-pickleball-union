import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {listOrganisations} from "@/lib/events/service";
import {actOnPaPilot,paPilotAvailable,readPaPilot} from "@/lib/scheduling/pa-pilot-service";
import {parsePaAction} from "@/lib/scheduling/pa-pilot";
import {naturalPilotVoice} from "@/lib/scheduling/pa-voice";
export const dynamic="force-dynamic";
async function authorised(){
  const account=await signedInAccount();
  if(!account)return {error:controlError(401,"signin")};
  if(!(await listOrganisations(account)).length)return {error:controlError(403,"scope")};
  if(!await paPilotAvailable())return {error:controlError(503,"unavailable")};
  return {account};
}
export async function GET(){
  try{const auth=await authorised();if(auth.error)return auth.error;return controlJson(await readPaPilot(auth.account!));}
  catch{return controlError(503,"unavailable");}
}
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"scope");
  try{
    const auth=await authorised();if(auth.error)return auth.error;
    const body=await controlBody(request);if(!body||!Number.isSafeInteger(body.revision)||Number(body.revision)<0)return controlError(400,"invalid");
    const action=parsePaAction(body);if(!action)return controlError(400,"invalid");
    const result=await actOnPaPilot(auth.account!,Number(body.revision),action);
    if(result.error)return controlError(409,result.error);
    if(result.audio){
      const bytes=await naturalPilotVoice(auth.account!,result.audio.row,result.audio.locale);
      if(!bytes)return controlError(503,"voice");
      return new Response(bytes as BodyInit,{headers:{"Content-Type":"audio/mpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-PA-Revision":String(result.snapshot!.revision)}});
    }
    return controlJson({snapshot:result.snapshot,claim:result.claim});
  }catch{return controlError(503,"unavailable");}
}
