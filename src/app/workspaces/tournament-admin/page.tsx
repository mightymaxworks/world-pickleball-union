import Link from "next/link";
import { redirect } from "next/navigation";
import { signedInAccount } from "@/lib/control/http";
import { hostOnboardingReady,pendingHosts,tournamentDashboardReviewer } from "@/lib/events/host-onboarding";
import { workspaceSignIn } from "@/lib/public-paths";
import ReviewHosts from "@/app/control/tournament-hosts/review";
import "@/app/control/control.css";

export const dynamic="force-dynamic";
export const metadata={title:"Tournament admin | WPU",robots:{index:false,follow:false}};

export default async function TournamentAdmin(){
  const account=await signedInAccount().catch(()=>null);
  if(!account)redirect(workspaceSignIn);
  const reviewer=await tournamentDashboardReviewer(account).catch(()=>null);
  if(!reviewer)return <main className="wc"><div className="wc-content"><Link href="/workspaces">Back to Workspaces</Link>
    <h1>Tournament admin</h1><p>Your WPU account does not have tournament approval access.</p>
    <p>If you expected access, check that you are signed in with your WPU operations or platform administrator account.</p>
  </div></main>;
  const ready=await hostOnboardingReady().catch(()=>false);
  return <main className="wc"><div className="wc-content"><Link href="/workspaces">Back to Workspaces</Link>
    <h1>Tournament admin</h1>
    <p>Review applications for tournament hosting. Approval creates a private event. It does not publish it or open entries.</p>
    {ready?<ReviewHosts items={await pendingHosts(reviewer)} endpoint="/api/workspaces/tournament-admin"/>:
      <p role="status">Host applications are not open yet.</p>}
  </div></main>;
}
