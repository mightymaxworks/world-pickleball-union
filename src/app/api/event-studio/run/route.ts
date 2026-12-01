import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId } from "@/lib/events/model";
import { getEvent } from "@/lib/events/service";
import { changeRun, liveCourtRehearsal, runChoices, runWorkspace, tournamentRunReady } from "@/lib/tournaments/service";

export const dynamic="force-dynamic";
const unavailable=()=>controlError(503,"Run tournament is temporarily unavailable.");
async function scope(event:unknown) {
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to Event Studio.");
  if(!isEventId(event))return controlError(400,"Choose a tournament.");
  if(!await tournamentRunReady())return unavailable();
  if(!await getEvent(account,event))return controlError(404,"Tournament not available in your workspace.");
  return {account,event};
}
export async function GET(request:Request) {
  try {
    const q=new URL(request.url).searchParams;
    const ctx=await scope(q.get("event"));
    if(ctx instanceof Response)return ctx;
    const division=q.get("division");
    if(division===null)return controlJson({divisions:await runChoices(ctx.account,ctx.event)});
    if(!isEventId(division))return controlError(400,"Choose a division.");
    if(q.get("view")==="rehearsal"){
      const snapshot=await liveCourtRehearsal(ctx.account,ctx.event,division);
      return snapshot?controlJson({snapshot}):controlError(422,"Lock the live roster and create matches before starting this rehearsal.");
    }
    const run=await runWorkspace(ctx.account,ctx.event,division);
    return run?controlJson({run}):controlError(404,"Division not available in Run tournament.");
  }catch{return unavailable();}
}
export async function POST(request:Request) {
  if(!isSameOrigin(request))return controlError(403,"This request did not come from Event Studio.");
  try {
    const body=await controlBody(request,20000);
    if(!body||!isEventId(body.division))return controlError(400,"Choose a division.");
    const ctx=await scope(body.event);
    if(ctx instanceof Response)return ctx;
    const result=await changeRun(ctx.account,ctx.event,body.division,body);
    return result.ok?("preview" in result?controlJson({preview:result.preview}):controlJson({run:result.run})):controlError(result.status,result.error);
  }catch{return unavailable();}
}
