import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { organiserApplicationsReady,submitOrganiserApplication } from "@/lib/events/organiser-applications";

export const dynamic="force-dynamic";

export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"Open the application from WPU.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in to WPU first.");
    if(!await organiserApplicationsReady())return controlError(503,"Organiser applications are not available yet.");
    const body=await controlBody(request,10000);
    if(!body)return controlError(422,"Check the form and try again.");
    const status=await submitOrganiserApplication(account,body);
    return status===200?controlJson({ok:true}):controlError(status,status===409?
      "The application could not be submitted. Refresh to check your status and confirm any linked enquiry belongs to your WPU account.":"Choose who you’re organising for and fill in the required fields.");
  }catch{return controlError(503,"The application could not be saved. Try again shortly.");}
}
