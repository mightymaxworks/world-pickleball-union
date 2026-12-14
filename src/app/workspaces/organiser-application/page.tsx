import Link from "next/link";
import { PublicShell } from "@/app/public-event-tools/public-shell";
import { signedInAccount } from "@/lib/control/http";
import { listOrganisations } from "@/lib/events/service";
import { canApplyForOrganiser,linkableCompetitionEnquiries,organiserApplication,organiserApplicationsReady } from "@/lib/events/organiser-applications";
import ApplicationForm from "./application-form";
import "@/app/public-event-tools/public-events.css";

export const dynamic="force-dynamic";
export const metadata={title:"Become a tournament organiser | WPU",robots:{index:false,follow:false}};

export default async function OrganiserApplicationPage(){
  const account=await signedInAccount().catch(()=>null);
  const ready=account?await organiserApplicationsReady().catch(()=>false):false;
  const [application,allowed,organisations]=account&&ready?await Promise.all([
    organiserApplication(account),canApplyForOrganiser(account),listOrganisations(account),
  ]):[null,false,[]];
  const editable=allowed&&(!application||application.state==="changes");
  return <PublicShell>
    <header className="wpe-lead">
      <p><Link className="wpe-inline" href="/workspaces">Back to Workspaces</Link></p>
      <p className="wpe-kicker">Event Studio</p><h1>Become a tournament organiser</h1>
      <p>Apply once for an organiser workspace. After approval, you can create your own tournaments.</p>
    </header>
    {!account?<section className="wpe-panel wpe-stack"><h2>Start with your verified WPU account</h2>
      <div className="wpe-actions"><Link href="/join?mode=login&from=organiser-application" className="wpe-button wpe-primary">Sign in to WPU</Link>
      <Link href="/join?from=organiser-application" className="wpe-button">Create a WPU account</Link></div></section>:
      !ready?<p className="wpe-notice">Organiser applications are not available yet.</p>:
      organisations.length?<section className="wpe-panel wpe-stack"><h2>Your workspace is ready</h2>
        <p>You don’t need to apply again to create another tournament.</p><div><Link href="/event-studio" className="wpe-button wpe-primary">Open Event Studio</Link></div></section>:
      application?.state==="requested"?<section className="wpe-panel wpe-stack"><h2>Awaiting review</h2>
        <p>WPU has received your organiser application. Check back here for the decision.</p></section>:
      application?.state==="declined"?<section className="wpe-panel wpe-stack"><h2>Application declined</h2><p>{application.note}</p></section>:
      application?.state==="approved"?<section className="wpe-panel wpe-stack"><h2>Workspace access unavailable</h2><p>Contact WPU if you believe your organiser access should still be active.</p></section>:
      !editable?<section className="wpe-panel wpe-stack"><h2>Applications are by invitation during the pilot</h2>
        <p>If WPU invited you, check that you’ve signed in to the account with the invited Passport ID.</p></section>:
      <>{application?.state==="changes"&&<section className="wpe-panel wpe-stack"><h2>Changes requested</h2><p>{application.note}</p></section>}
        <ApplicationForm application={application} enquiries={await linkableCompetitionEnquiries(account)}/></>}
  </PublicShell>;
}
