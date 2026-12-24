
import {RoleCopy,RoleLanguage} from "./role-locale";
import {mixedRotationProgrammeReady} from "@/lib/tournaments/rotation-division-publication";
import { communityReady } from "@/lib/events/community-service";
import { isEventId } from "@/lib/events/model";
import { workspaceAuthPaths } from "@/lib/events/workspace";
import { pilotOrganiserPrefix, tournamentTestEventId } from "@/lib/events/tournament-test-event";
import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { StudioBrand, studioLocaleConfig } from "./studio-brand";
import { StudioLocaleProvider } from "./studio-locale";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signedInAccount } from "@/lib/control/http";
import { eventStudioReady, listEvents, listOrganisations } from "@/lib/events/service";
import { sharedCourtsEnabled } from "@/lib/scheduling/shared-court-service";
import { privateTeamPilotEnabled } from "@/lib/team-events/private-service";
import Studio from "./studio";
import { externalRosterEventId } from "@/lib/tournaments/entrant";
import HostSetup from "./host-setup";
import { hostDraft,hostOnboardingReady,hostStartAllowed } from "@/lib/events/host-onboarding";
import "./studio.css";
import "./connected.css";
import "./participants.css";
import "./experience-foundation.css";
import "./attention.css";

export const dynamic="force-dynamic";
export const metadata: Metadata={title:"WPU Event Studio",robots:{index:false,follow:false}};

async function loadStudio() {
  try {
    const account=await signedInAccount();
    if (!account) return {status:"signed-out" as const};
    if (!await eventStudioReady()) return {status:"pending" as const};
    const [organisations,events]=await Promise.all([listOrganisations(account),listEvents(account)]);
    const onboarding=organisations.length===0&&await hostOnboardingReady().catch(()=>false)&&await hostStartAllowed(account).catch(()=>false);
    return {status:"ready" as const,organisations,events,onboarding,communityAvailable:await communityReady().catch(()=>false),mixedRotationAvailable:await mixedRotationProgrammeReady().catch(()=>false),draft:onboarding?await hostDraft(account):null};
  } catch { return {status:"unavailable" as const}; }
}
export default async function EventStudioPage({searchParams}:PageProps<"/event-studio">) {
  const query=await searchParams;
  if(query.workspace!==undefined&&query.workspace!=="mine")redirect("/event-studio");
  const state=await loadStudio();
  const content=state.status==="signed-out" ? <section className="es-gate"><p className="es-kicker"><RoleCopy text="Organiser workspace"/></p>
    <h1><RoleCopy text="Make it an event."/></h1><p><RoleCopy text="Sign in with your WPU account to find your organisation’s workspace."/></p>
    <Link className="es-primary" href={workspaceAuthPaths({event:query.event,step:query.step,view:query.view,division:query.division},isEventId).signIn}><RoleCopy text="Sign in to WPU"/></Link></section>
    : state.status==="pending" ? <section className="es-gate"><h1><RoleCopy text="Event Studio is not available yet."/></h1><p><RoleCopy text="Please check back shortly."/></p></section>
    : state.status==="unavailable" ? <section className="es-gate"><h1><RoleCopy text="Event Studio is temporarily unavailable."/></h1><p><RoleCopy text="Reload the page to try again."/></p></section>
    : state.organisations.length ? <Studio organisations={state.organisations} initialEvents={state.events} initialOrganisationId={state.organisations.find(o=>!o.id.startsWith(pilotOrganiserPrefix))?.id} initialEventId={typeof query.event==="string"?query.event:undefined} initialWorkspace={{step:query.step,view:query.view,division:query.division}} communityAvailable={state.communityAvailable} mixedRotationAvailable={state.mixedRotationAvailable} connected guided privateTeamCourts={sharedCourtsEnabled()} privateTeamSetup={privateTeamPilotEnabled()} tournamentTestEvent={tournamentTestEventId()} realScheduleEvent={externalRosterEventId()}/>
    : state.onboarding ? <HostSetup initial={state.draft}/>
    : <section className="es-gate"><p className="es-kicker"><RoleCopy text="Organiser access"/></p><h1><RoleCopy text="No workspace assigned."/></h1>
      <p><RoleCopy text="Apply once to become a WPU tournament organiser. If you’ve already applied, use the same page to check your status."/></p>
      <Link className="es-primary" href="/workspaces/organiser-application"><RoleCopy text="Become a tournament organiser"/></Link>
      <Link className="es-secondary" href="/competitions#competition-interest"><RoleCopy text="Ask about hosting"/></Link>
      <Link className="es-secondary" href="/passport"><RoleCopy text="Go to Player Passport"/></Link></section>;
  const publicGate=state.status==="signed-out";
  const localeConfig=studioLocaleConfig();
  return <StudioLocaleProvider config={localeConfig}>{publicGate?<SiteHeader/>:<StudioBrand/>}
    <main className="es es-wpu-studio" data-waypoint-experience="2.1"><div className="es-shell">{publicGate&&localeConfig&&<RoleLanguage/>}{content}</div></main>
    {publicGate&&<SiteFooter/>}
  </StudioLocaleProvider>;
}

