import { accessEmail,controlConfig } from "@/lib/control/access";
import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { canReviewHosts,pendingHosts,reviewHost } from "@/lib/events/host-onboarding";

export const dynamic="force-dynamic";
async function scope(r:Request){
  const config=controlConfig();
  const account=await signedInAccount();
  const email=config&&accessEmail(r.headers.get("cf-access-jwt-assertion"),config,"api");
  if(!account||!email||!await canReviewHosts({account,email}))return controlError(403,"WPU administrator access is required.");
  return {account,email};
}
export async function GET(r:Request){
  try{
    const reviewer=await scope(r);
    return reviewer instanceof Response?reviewer:controlJson({hosts:await pendingHosts(reviewer)});
  }catch{return controlError(503,"Host review is temporarily unavailable.");}
}
export async function POST(r:Request){
  if(!isSameOrigin(r))return controlError(403,"Open host review from WPU Control.");
  try{
    const reviewer=await scope(r);
    if(reviewer instanceof Response)return reviewer;
    const body=await controlBody(r);
    if(!body)return controlError(400,"Choose a review decision and enter a note.");
    return await reviewHost(reviewer,body)?controlJson({ok:true}):controlError(409,"This request has changed or cannot be reviewed. Reload and check your note.");
  }catch{return controlError(503,"Couldn’t save the decision.");}
}
