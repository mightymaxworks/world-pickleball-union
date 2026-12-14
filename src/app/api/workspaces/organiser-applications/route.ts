import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { tournamentDashboardReviewer } from "@/lib/events/host-onboarding";
import { decideOrganiserApplication,inviteOrganiser,organiserApplicationsReady } from "@/lib/events/organiser-applications";

export const dynamic="force-dynamic";
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"Open the request from Tournament admin.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to WPU first.");
    const reviewer=await tournamentDashboardReviewer(account);
    if(!reviewer)return controlError(403,"Tournament approval access is required.");
    if(!await organiserApplicationsReady())return controlError(503,"Organiser applications are not available yet.");
    const body=await controlBody(request);
    if(!body)return controlError(422,"Check the form and try again.");
    if(body.action==="invite"){
      return await inviteOrganiser(reviewer,body.passport)?controlJson({ok:true}):controlError(409,
        "No invitation was added. Check the verified Passport ID and whether that organiser already has an invitation or workspace.");
    }
    return await decideOrganiserApplication(reviewer,body)?controlJson({ok:true}):controlError(409,"The request could not be reviewed. Check your note and refresh the application.");
  }catch{return controlError(503,"The change could not be saved. Try again shortly.");}
}
