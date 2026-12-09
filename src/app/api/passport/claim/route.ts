import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { passportClaim } from "@/lib/entries/passport-claims";

export const dynamic="force-dynamic";
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"Open the claim directly on WPU.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to your WPU Passport to claim results.");
    const body=await controlBody(request);
    if(!body||(body.action!=="preview"&&body.action!=="claim"))return controlError(400,"Enter your claim code.");
    const result=await passportClaim(account,body);
    return result.ok?controlJson(result):controlError(result.status,result.error);
  }catch{return controlError(503,"Could not check the claim now. Try again shortly.");}
}
