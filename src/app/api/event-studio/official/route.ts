import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { changeOfficialFixture, officialFixtures } from "@/lib/tournaments/official-reporting";

export const dynamic="force-dynamic";
const unavailable=()=>controlError(503,"Score reporting is temporarily unavailable. Try again shortly.");
export async function GET(){
  try{
    const account=await signedInAccount();
    return account?controlJson({fixtures:await officialFixtures(account)}):controlError(401,"Sign in with your WPU Passport.");
  }catch{return unavailable();}
}
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"Use the WPU official page to send court updates.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in with your WPU Passport.");
    const body=await controlBody(request);
    if(!body)return controlError(400,"Choose an assigned match and a court action.");
    const result=await changeOfficialFixture(account,body);
    return result.ok?controlJson({match:result.match}):controlError(result.status,result.error);
  }catch{return unavailable();}
}
