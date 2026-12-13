import { teamResultExport } from "@/lib/team-events/public-results-service";
import { teamResultCsv } from "@/lib/team-events/publication";
import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId } from "@/lib/events/model";
import { changePrivateTeamRun, privateTeamPilotEnabled, readPrivateTeamRun, searchPrivateTeamPlayers } from "@/lib/team-events/private-service";
import { RunError } from "@/lib/team-events/private-run";

export const dynamic="force-dynamic";
const failure=(error:unknown)=>error instanceof RunError?controlError(error.status,error.message):controlError(503,"Private tournament is unavailable.");

export async function GET(request:Request){
  try{
    const q=new URL(request.url).searchParams,event=q.get("event");
    if(!isEventId(event))return controlError(400,"Choose a tournament.");
    if(!privateTeamPilotEnabled(event))return controlError(404,"Private tournament not found.");
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in with your WPU Passport.");
    if(q.get("view")==="export"){
      const file=q.get("file");
      if(file!=="csv"&&file!=="json")return controlError(400,"Choose CSV or JSON.");
      const result=await teamResultExport(account,event);
      if(!result)return controlError(404,"No verified team export is available.");
      return new Response(file==="csv"?teamResultCsv(result.verifiedResults):JSON.stringify(result,null,2),{headers:{
        "Content-Type":file==="csv"?"text/csv; charset=utf-8":"application/json; charset=utf-8",
        "Content-Disposition":'attachment; filename="wpu-team-results.'+file+'"',
        "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
      }});
    }
    return controlJson(q.get("view")==="passport-search"?await searchPrivateTeamPlayers(account,event,q.get("q")??""):await readPrivateTeamRun(account,event));
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  if(!isSameOrigin(request))return controlError(403,"This request did not come from WPU.");
  try{
    const account=await signedInAccount();
    if(!account)return controlError(401,"Sign in with your WPU Passport.");
    const command=await controlBody(request,8192);
    if(!command||!isEventId(command.event))return controlError(400,"Choose a tournament.");
    if(!privateTeamPilotEnabled(command.event))return controlError(404,"Private tournament not found.");
    return controlJson(await changePrivateTeamRun(account,command.event,command));
  }catch(error){return failure(error);}
}
