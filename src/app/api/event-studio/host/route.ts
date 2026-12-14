import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { editHostDraft,hostDraft,hostOnboardingReady,hostStartAllowed } from "@/lib/events/host-onboarding";

export const dynamic="force-dynamic";
async function scope(){
  if(!await hostOnboardingReady())return controlError(404,"Host setup is not available.");
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to WPU first.");
  return (await hostStartAllowed(account))?account:controlError(404,"Host setup is not available.");
}
export async function GET(){
  try{
    const account=await scope();
    return account instanceof Response?account:controlJson({draft:await hostDraft(account)});
  }catch{return controlError(503,"Host setup is temporarily unavailable.");}
}
export async function POST(r:Request){
  if(!isSameOrigin(r))return controlError(403,"Open host setup from WPU.");
  try{
    const account=await scope();
    if(account instanceof Response)return account;
    const body=await controlBody(r);
    if(!body)return controlError(400,"Check the form and try again.");
    const result=await editHostDraft(account,body);
    return result.draft?controlJson(result):controlError(result.status,result.error);
  }catch{return controlError(503,"Couldn’t save host setup.");}
}
