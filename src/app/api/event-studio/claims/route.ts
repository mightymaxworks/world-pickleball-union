import { controlBody,controlError,controlJson,isSameOrigin,signedInAccount } from "@/lib/control/http";
import { getEvent } from "@/lib/events/service";
import { isEventId } from "@/lib/events/model";
import { issuePassportClaim,organiserClaims,passportClaimsReady,revokePassportClaim } from "@/lib/entries/passport-claims";
import { externalRosterEnabled } from "@/lib/tournaments/entrant";

export const dynamic="force-dynamic";
async function scope(event:unknown){
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to Event Studio.");
  if(!isEventId(event)||!externalRosterEnabled(event)||!await passportClaimsReady()||!await getEvent(account,event))
    return controlError(404,"Claims are not available for this event.");
  return {account,event};
}
export async function GET(request:Request){
  try{
    const access=await scope(new URL(request.url).searchParams.get("event"));
    if(access instanceof Response)return access;
    return controlJson({players:await organiserClaims(access.account,access.event)});
  }catch{return controlError(503,"Could not load Passport claims.");}
}
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"Open this event directly on WPU.");
  try{
    const command=await controlBody(request);
    if(!command||(command.action!=="issue"&&command.action!=="revoke"))return controlError(400,"Choose a claim action.");
    const access=await scope(command.event);
    if(access instanceof Response)return access;
    const result=await (command.action==="issue"?issuePassportClaim:revokePassportClaim)(access.account,access.event,command);
    return result.ok?controlJson(result):controlError(result.status,result.error);
  }catch{return controlError(503,"Could not update this Passport claim.");}
}
