import Link from "next/link";
import { redirect } from "next/navigation";
import { workspaceSignIn } from "@/lib/public-paths";
import { headers } from "next/headers";
import { accessEmail, controlConfig, identityMatchesAccess } from "@/lib/control/access";
import { signedInAccount } from "@/lib/control/http";
import { canReviewOrganisationIntake } from "@/lib/control/organisation-intake";
import { hasAffiliationRole } from "@/lib/control/affiliations";
import { canReviewSanctions } from "@/lib/events/sanction-service";
import { canPublishFederation } from "@/lib/federations/activation";
import { federationAdminScopes, federationPilotEnabled } from "@/lib/federations/service";
import { staffScope } from "@/lib/public-events/service";
import { queryD1 } from "@/lib/supporters-db";
import { tournamentDashboardReviewer } from "@/lib/events/host-onboarding";
import { officialFixtures } from "@/lib/tournaments/official-reporting";
import {PublicCopy} from "@/app/event-studio/public-locale";
import { PublicShell } from "../public-event-tools/public-shell";
import "../public-event-tools/public-events.css";

export const dynamic="force-dynamic";
export const metadata={title:"WPU Workspaces",robots:{index:false}};
export default async function Workspaces(){
  const account=await signedInAccount().catch(()=>null);
  if(!account)redirect(workspaceSignIn);
  const request=await headers(), assertion=request.get("cf-access-jwt-assertion"), config=controlConfig();
  const email=config&&assertion?accessEmail(assertion,config,"page"):null;
  const staff=account&&email&&await identityMatchesAccess(account,email).catch(()=>false)?{account,email}:null;
  const [claims,assignments,scopes,control,tournamentAdmin]=await Promise.all([
    account?queryD1("SELECT credential FROM wpu_official_applications WHERE account_id=? AND state='approved'",[account]).catch(()=>[]):[],
    account?officialFixtures(account).catch(()=>[]):[],
    staff&&federationPilotEnabled()?federationAdminScopes(staff).catch(()=>[]):[],
    staff?Promise.all([queryD1(`SELECT 1 WHERE ${staffScope}`,[staff.account,staff.email]).then(rows=>rows.length>0).catch(()=>false),
      canReviewOrganisationIntake(staff).catch(()=>false),hasAffiliationRole(staff.account).catch(()=>false),
      canReviewSanctions(staff).catch(()=>false),canPublishFederation(staff).catch(()=>false)]).then(rights=>rights.some(Boolean)):false,
    tournamentDashboardReviewer(account).catch(()=>null),
  ]);
  const links=[
    ["Open Event Studio","Create and manage tournaments.","/event-studio"],
    ["Become a tournament organiser","Apply or check your organiser application.","/workspaces/organiser-application"],
    ["My Passport","Manage your player identity, entries and credentials.","/passport"],
    ["Federations","Find a federation and check its public affiliation options.","/federations"],
    ["Become a WPU Official","Apply to report scores or officiate matches.","/officiating"],
    ...(claims.length||assignments.length?[["My assignments","Open your match official desk.","/event-studio/official"]]:[]),
    ...(scopes.length?[["Federation tools","Manage federation members and rosters.","/control?view=members"]]:[]),
    ...(tournamentAdmin?[["Tournament admin","Review and approve tournament host applications.","/workspaces/tournament-admin"]]:[]),
    ...(control?[["WPU Control","Open the WPU staff console.","/control"]]:[]),
  ];
  return <PublicShell localized><header className="wpe-lead"><p className="wpe-kicker"><PublicCopy text="World Pickleball Union"/></p><h1><PublicCopy text="Workspaces"/></h1><p><PublicCopy text="Go straight to the tools you need."/></p></header>
    <div className="wpu-home-tool-grid">{links.map(([label,detail,href])=><Link key={href} href={href}><strong><PublicCopy text={label}/></strong><span><PublicCopy text={detail}/></span></Link>)}</div>
    {!staff&&<p className="wpe-stack"><Link className="wpe-inline" href="/control"><PublicCopy text="WPU staff or federation administrator? Open the staff access gate"/></Link></p>}
  </PublicShell>;
}
