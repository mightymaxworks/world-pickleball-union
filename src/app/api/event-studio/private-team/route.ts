import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId } from "@/lib/events/model";
import { changePrivateTeamRun, privateTeamPilotEnabled, readPrivateTeamRun } from "@/lib/team-events/private-service";
import { RunError } from "@/lib/team-events/private-run";

export const dynamic="force-dynamic";
const failure=(error:unknown)=>error instanceof RunError?controlError(error.status,error.message):controlError(503,"Private tournament is unavailable.");

export async function GET(request:Request){
  if(!privateTeamPilotEnabled())return controlError(404,"Private tournament not found.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in with your WPU Passport.");
    const event=new URL(request.url).searchParams.get("event");
    return isEventId(event)?controlJson(await readPrivateTeamRun(account,event)):controlError(400,"Choose a tournament.");
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  if(!privateTeamPilotEnabled())return controlError(404,"Private tournament not found.");
  if(!isSameOrigin(request))return controlError(403,"This request did not come from WPU.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in with your WPU Passport.");
    const command=await controlBody(request,8192);
    if(!command||!isEventId(command.event))return controlError(400,"Choose a tournament.");
    return controlJson(await changePrivateTeamRun(account,command.event,command));
  }catch(error){return failure(error);}
}
