import { communityReady } from "@/lib/events/community-service";
import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId, isOrganisationId, parseDraft, type EventRecord } from "@/lib/events/model";
import { changeEvent, createEvent, eventStudioReady, listEvents, listOrganisations, setEventArchived } from "@/lib/events/service";

import { changeRun, eventRunChoices, runWorkspace, tournamentRunReady } from "@/lib/tournaments/service";
import { approvedHostEvent } from "@/lib/events/host-onboarding";
import { externalSinglesInUse } from "@/lib/entries/external-roster";
import { canUpdateMatchRules } from "@/lib/tournaments/round-robin";
import { singlesRunEnabled } from "@/lib/tournaments/entrant";

async function syncScoringRules(account:string,event:EventRecord,division:string){
  if(event.publishedRevision===null)return {status:"setup-only" as const};
  if(!await tournamentRunReady())return {status:"pending" as const,error:"The scoring desk is temporarily unavailable."};
  const includeSingles=singlesRunEnabled(event.id)||await approvedHostEvent(event.id)||await externalSinglesInUse(event.id);
  const live=(await eventRunChoices(account,event.id,includeSingles)).find(d=>d.id===division);
  if(!live)return {status:"setup-only" as const};
  const run=await runWorkspace(account,event.id,division,live.entrantKind,!!live.format);
  if(!run||run.eventRevision!==event.revision||!run.draftMatchFormats)
    return {status:"pending" as const,error:"The division changed. Reload before applying its scoring rules."};
  if(!run.state.pairs.length&&!run.state.matchFormatsOverride||!run.draftRulesPending)
    return {status:"applied" as const};
  const result=await changeRun(account,event.id,division,{
    action:"set-match-formats",formats:run.draftMatchFormats,revision:run.revision,eventRevision:event.revision,
  },live.entrantKind,!!live.format);
  return result.ok?{status:"applied" as const,upcoming:result.run?.state.matches.filter(canUpdateMatchRules).length??0}:
    {status:"pending" as const,error:result.error};
}

export const dynamic="force-dynamic";

export async function GET() {
  try {
    const account=await signedInAccount();
    if (!account) return controlError(401,"Sign in to WPU to open Event Studio.");
    if (!await eventStudioReady()) return controlError(503,"Event Studio is not available yet.");
    const [organisations,events]=await Promise.all([listOrganisations(account),listEvents(account)]);
    return controlJson({organisations,events});
  } catch { return controlError(503,"Event Studio is temporarily unavailable. Try again shortly."); }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return controlError(403,"This request did not come from Event Studio.");
  try {
    const account=await signedInAccount();
    if (!account) return controlError(401,"Your session has ended. Sign in to WPU and try again.");
    if (!await eventStudioReady()) return controlError(503,"Event Studio is not available yet.");
    const body=await controlBody(request,96000);
    if (!body) return controlError(400,"The event could not be read. Check the fields and try again.");
    if (body.action==="create") {
      const draft=parseDraft(body.draft);
      if (!draft || !isOrganisationId(body.organisation)) return controlError(400,"Choose an organisation and check the event fields.");
      if(draft.community&&!await communityReady())
        return controlError(503,"Community event setup is temporarily unavailable.");
      const event=await createEvent(account,body.organisation,draft,true);
      return event ? controlJson({event},201) : controlError(404,"Organisation not available in your workspace.");
    }
    const {action,id,revision}=body;
    if((action==="archive"||action==="restore")&&isEventId(id)&&typeof revision==="number"&&Number.isSafeInteger(revision)&&revision>=1){
      const status=await setEventArchived(account,id,revision,action==="archive");
      if(status==="ok")return controlJson({events:await listEvents(account)});
      if(status==="entries")return controlError(409,"This event has WPU registration history and cannot be deleted here.");
      if(status==="unavailable")return controlError(503,"Event deletion is not available yet.");
      return controlError(409,"The event changed or is not available. Reload and try again.");
    }
    if ((action!=="save" && action!=="publish" && action!=="unpublish") || !isEventId(id)
        || typeof revision!=="number" || !Number.isSafeInteger(revision) || revision<1)
      return controlError(400,"That event change is not valid.");
    const draft=action==="save" ? parseDraft(body.draft) : undefined;
    if (draft===null) return controlError(400,"Check the event fields before saving.");
    const scoringDivision=body.scoringDivision;
    if(scoringDivision!==undefined&&(action!=="save"||!isEventId(scoringDivision)||
      !draft?.divisions.some(d=>d.id===scoringDivision&&d.kind!=="team"&&d.matchFormats)))
      return controlError(400,"Choose the singles or doubles division whose scoring rules you are saving.");
    const token=body.keepRegistered;
    if(token!==undefined&&(action!=="publish"||typeof token!=="string"||!(/^[a-f0-9]{64}$/).test(token)))
      return controlError(400,"Review the registered settings before publishing.");
    const result=await changeEvent(account,id,revision,action,draft,token as string|undefined);
    if (result.status==="ok"){
      const scoring=typeof scoringDivision!=="string"?undefined:result.event.revision!==revision+1?
        {status:"pending" as const,error:"The draft changed again. Review the latest rules before applying them."}:
        await syncScoringRules(account,result.event,scoringDivision)
          .catch(()=>({status:"pending" as const,error:"The scoring desk could not confirm the update."}));
      return controlJson({event:result.event,...(scoring?{scoring}:{})});
    }
    if (result.status==="missing") return controlError(404,"Event not available in your workspace.");
    if (result.status==="stale") return controlError(409,"This event has changed in another session. Reload before applying your update.");
    return controlJson({error:result.issues.join(" "),...("recovery" in result?{recovery:result.recovery}:{})},422);
  } catch { return controlError(503,"The change could not be confirmed. Reload before trying again."); }
}
