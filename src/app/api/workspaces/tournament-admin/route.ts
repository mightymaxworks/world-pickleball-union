import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { hostOnboardingReady,pendingHosts,reviewHost,tournamentDashboardReviewer } from "@/lib/events/host-onboarding";

export const dynamic="force-dynamic";

async function scope(){
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to WPU first.");
  const reviewer=await tournamentDashboardReviewer(account);
  if(!reviewer)return controlError(403,"Your WPU account does not have tournament approval access.");
  if(!await hostOnboardingReady())return controlError(409,"Host applications are not open yet.");
  return reviewer;
}

export async function GET(){
  try{
    const reviewer=await scope();
    return reviewer instanceof Response?reviewer:controlJson({hosts:await pendingHosts(reviewer)});
  }catch{return controlError(503,"Host review is temporarily unavailable.");}
}
export async function POST(r:Request){
  if(!isSameOrigin(r))return controlError(403,"Open Tournament admin from WPU Workspaces.");
  try{
    const reviewer=await scope();
    if(reviewer instanceof Response)return reviewer;
    const body=await controlBody(r);
    if(!body)return controlError(400,"Choose a review decision and enter a note.");
    return await reviewHost(reviewer,body)?controlJson({ok:true}):controlError(409,"This request has changed or cannot be reviewed. Reload and check your note.");
  }catch{return controlError(503,"Couldn’t save the decision.");}
}
