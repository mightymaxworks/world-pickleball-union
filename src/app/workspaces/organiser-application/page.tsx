import Link from "next/link";
import {PublicCopy} from "@/app/event-studio/public-locale";
import { PublicShell } from "@/app/public-event-tools/public-shell";
import { signedInAccount } from "@/lib/control/http";
import { listOrganisations } from "@/lib/events/service";
import { canApplyForOrganiser,linkableCompetitionEnquiries,organiserApplication,organiserApplicationsReady } from "@/lib/events/organiser-applications";
import { identityHasOrganiserApproval } from "@/lib/events/organiser-identity";
import ApplicationForm from "./application-form";
import OrganiserAccess from "./organiser-access";
import "@/app/public-event-tools/public-events.css";

export const dynamic="force-dynamic";
export const metadata={title:"Become a tournament organiser | WPU",robots:{index:false,follow:false}};

export default async function OrganiserApplicationPage(){
  const account=await signedInAccount().catch(()=>null);
  const ready=await organiserApplicationsReady().catch(()=>false);
  const [application,allowed,organisations,covered]=account&&ready?await Promise.all([
    organiserApplication(account),canApplyForOrganiser(account),listOrganisations(account),identityHasOrganiserApproval(account),
  ]):[null,false,[],false];
  const editable=allowed&&(!application||application.state==="changes");
  return <PublicShell localized>
    <header className="wpe-lead">
      <p><Link className="wpe-inline" href="/workspaces"><PublicCopy text="Back to Workspaces"/></Link></p>
      <p className="wpe-kicker"><PublicCopy text="Event Studio"/></p><h1><PublicCopy text="Become a tournament organiser"/></h1>
      <p><PublicCopy text="Apply once for an organiser workspace. Approved pilot organisers can test singles, doubles and team competitions in unlisted events."/></p>
    </header>
    {!ready?<p className="wpe-notice"><PublicCopy text="Organiser applications are not available yet."/></p>:
      !account?<OrganiserAccess/>:
      organisations.length?<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Your workspace is ready"/></h2>
        <p><PublicCopy text="Open your organiser dashboard to create your own tournament or continue a saved draft. You don’t need to apply again."/></p><div><Link href="/event-studio?workspace=mine" className="wpe-button wpe-primary"><PublicCopy text="Open my Event Studio"/></Link></div></section>:
      application?.state==="approved"?<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Workspace access unavailable"/></h2><p><PublicCopy text="Contact WPU if you believe your organiser access should still be active."/></p></section>:
      covered?<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Organiser approval already exists"/></h2>
        <p><PublicCopy text="This WPU identity already has an organiser approval or workspace. Sign in with the account that was approved. Any duplicate requests are no longer waiting for review."/></p></section>:
      application?.state==="requested"?<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Awaiting review"/></h2>
        <p><PublicCopy text="WPU has received your organiser application. Check back here for the decision."/></p></section>:
      application?.state==="declined"?<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Application declined"/></h2><p>{application.note}</p></section>:
      !editable?<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Verify your WPU account to continue"/></h2>
        <p><PublicCopy text="Use your verified WPU account to apply. If you have just verified your account, reload the page."/></p></section>:
      <>{application?.state==="changes"&&<section className="wpe-panel wpe-stack"><h2><PublicCopy text="Changes requested"/></h2><p>{application.note}</p></section>}
        <ApplicationForm application={application} enquiries={await linkableCompetitionEnquiries(account)}/></>}
  </PublicShell>;
}
