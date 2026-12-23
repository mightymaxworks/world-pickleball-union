import { redirect } from "next/navigation";
import { isEventId, isEventSlug } from "@/lib/events/model";
import { workspaceAuthPaths } from "@/lib/events/workspace";
import { entryReturnPath } from "@/lib/entries/model";
import { controlConfig } from "@/lib/control/access";
import { federationPilotEnabled, federationPortal } from "@/lib/federations/service";
import { isFederationSlug } from "@/lib/federations/slug";
import {studioLocaleConfig} from "@/app/event-studio/studio-brand";
import {StudioLocaleProvider} from "@/app/event-studio/studio-locale";
import MembershipForm from "./form";

export const dynamic = "force-dynamic";

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ federation?: string | string[]; mode?: string | string[]; from?: string | string[]; event?: string | string[]; step?: string | string[]; view?: string | string[]; division?: string | string[]; invite?: string | string[] }> }) {
  const { federation, mode, from, event, step, view, division, invite } = await searchParams;
  if(from==="organiser-application")redirect("/workspaces/organiser-application");
  const returnToFederation = isFederationSlug(federation) && federationPilotEnabled() && controlConfig()
    && await federationPortal(federation, null).catch(() => null) ? federation : null;
  const config=studioLocaleConfig();
  return <StudioLocaleProvider config={config}><MembershipForm showLocale={!!config} federation={returnToFederation} eventStudio={!returnToFederation && from === "event-studio"} studioPath={workspaceAuthPaths({event,step,view,division},isEventId).returnTo} entryPath={!returnToFederation&&from==="match-official"?"/event-studio/official":from==="team-desk"&&isEventId(event)?"/event-studio/team?event="+event:from==="community-rsvp"&&isEventSlug(event)?"/events/"+event+"#community-registration":from==="event-entry"?entryReturnPath(event,division,invite):from==="passport-entries"?"/passport/entries"+(isEventSlug(event)?"?event="+encodeURIComponent(event):""):from==="workspaces"?"/workspaces":from==="community-event"?"/events/submit":from==="official-application"?"/officiating"+(isEventSlug(event)?"?event="+event:""):null} passportClaim={from==="passport-claim"} initialMode={mode === "login" ? "login" : "register"} /></StudioLocaleProvider>;
}
