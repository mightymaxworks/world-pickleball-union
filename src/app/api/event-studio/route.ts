import { communityPilotOrganisations, communityReady } from "@/lib/events/community-service";
import { pilotOrganiserPrefix } from "@/lib/events/tournament-test-event";
import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId, isOrganisationId, parseDraft } from "@/lib/events/model";
import { changeEvent, createEvent, eventStudioReady, listEvents, listOrganisations, setEventArchived } from "@/lib/events/service";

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
      if(draft.community&&(!body.organisation.startsWith(pilotOrganiserPrefix)||!communityPilotOrganisations().includes(body.organisation)||!await communityReady()))
        return controlError(403,"This event type is available in approved pilot workspaces.");
      const event=await createEvent(account,body.organisation,draft);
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
    const token=body.keepRegistered;
    if(token!==undefined&&(action!=="publish"||typeof token!=="string"||!(/^[a-f0-9]{64}$/).test(token)))
      return controlError(400,"Review the registered settings before publishing.");
    const result=await changeEvent(account,id,revision,action,draft,token as string|undefined);
    if (result.status==="ok") return controlJson({event:result.event});
    if (result.status==="missing") return controlError(404,"Event not available in your workspace.");
    if (result.status==="stale") return controlError(409,"This event has changed in another session. Reload before applying your update.");
    return controlJson({error:result.issues.join(" "),...("recovery" in result?{recovery:result.recovery}:{})},422);
  } catch { return controlError(503,"The change could not be confirmed. Reload before trying again."); }
}
