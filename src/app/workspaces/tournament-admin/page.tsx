import Link from "next/link";
import { redirect } from "next/navigation";
import { signedInAccount } from "@/lib/control/http";
import { competitionEnquiries,hostOnboardingReady,pendingHosts,tournamentDashboardReviewer } from "@/lib/events/host-onboarding";
import { displayDate } from "@/lib/events/model";
import { workspaceSignIn } from "@/lib/public-paths";
import ReviewHosts from "@/app/control/tournament-hosts/review";
import { PublicShell } from "@/app/public-event-tools/public-shell";
import "@/app/public-event-tools/public-events.css";
import "./tournament-admin.css";

export const dynamic="force-dynamic";
export const metadata={title:"Tournament admin | WPU",robots:{index:false,follow:false}};

function AdminHeading(){
  return <header className="wpe-lead">
    <p><Link className="wpe-inline" href="/workspaces">Back to Workspaces</Link></p>
    <p className="wpe-kicker">World Pickleball Union</p>
    <h1>Tournament admin</h1>
  </header>;
}

export default async function TournamentAdmin({searchParams}:PageProps<"/workspaces/tournament-admin">){
  const account=await signedInAccount().catch(()=>null);
  if(!account)redirect(workspaceSignIn);
  const reviewer=await tournamentDashboardReviewer(account).catch(()=>null);
  if(!reviewer)return <PublicShell><AdminHeading/><section className="wpe-panel wpe-stack">
    <h2>Approval access is required</h2>
    <p>Your WPU account does not have tournament approval access.</p>
    <p>If you expected access, check that you are signed in with your WPU operations or platform administrator account.</p>
  </section></PublicShell>;

  const raw=(await searchParams).enquiries;
  const page=typeof raw==="string"&&/^[1-9][0-9]{0,3}$/.test(raw)?Number(raw):1;
  const [ready,enquiries]=await Promise.all([
    hostOnboardingReady().catch(()=>false),
    competitionEnquiries(reviewer,page).catch(()=>null),
  ]);
  const hosts=ready?await pendingHosts(reviewer).catch(()=>null):[];
  const pageLink=(n:number)=>"/workspaces/tournament-admin"+(n>1?"?enquiries="+n:"")+"#competition-enquiries";
  return <PublicShell><AdminHeading/>
    <nav className="wpe-actions wpe-nav" aria-label="Tournament admin sections">
      <a className="wpe-button" href="#host-applications">Host applications</a>
      <a className="wpe-button" href="#competition-enquiries">Competition enquiries</a>
    </nav>
    <section className="wta-section wpe-stack" id="host-applications" aria-labelledby="wta-hosts">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-hosts">Host applications</h2>
        <p>These come from Event Studio. Approval gives the organiser a workspace and a private event. It does not publish the event or open entries.</p>
        {!ready?<p className="wpe-notice" role="status">Host applications are not open yet.</p>:
          hosts===null?<p role="status">Host applications couldn’t be loaded. Try refreshing the page.</p>:null}
      </div>
      {ready&&hosts!==null&&<ReviewHosts items={hosts} endpoint="/api/workspaces/tournament-admin" branded/>}
    </section>
    <section className="wta-section wpe-stack" id="competition-enquiries" aria-labelledby="wta-enquiries">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-enquiries">Competition enquiries</h2>
        <p>These came through the public Competition Interest form. They’re enquiries to follow up on, not applications you can approve for hosting.</p>
        {enquiries===null?<p role="status">Enquiries couldn’t be loaded. Try refreshing the page.</p>:
          enquiries.total===0?<p>No pending competition enquiries.</p>:
          <p><strong>{enquiries.total} pending {enquiries.total===1?"enquiry":"enquiries"}</strong></p>}
      </div>
      {!!enquiries&&enquiries.rows.map(row=><article className="wpe-panel wpe-stack wta-enquiry" key={row.id}>
        <h3>{row.organisation}</h3>
        <p className="wpe-muted">{[row.country,row.interest,displayDate(row.received)].filter(Boolean).join(" · ")}</p>
        <details className="wpe-filter-box">
          <summary>Read enquiry from {row.organisation}</summary>
          <div className="wta-enquiry-details">
            <p><strong>Contact</strong> {row.contact} · {row.email}</p>
            {row.date&&<p><strong>Proposed date</strong> {row.date}</p>}
            {row.message&&<p className="wta-message">{row.message}</p>}
          </div>
        </details>
      </article>)}
      {!!enquiries&&(page>1||page*20<enquiries.total)&&<nav className="wpe-actions" aria-label="Competition enquiry pages">
        {page>1&&<Link className="wpe-button" href={pageLink(page-1)}>Newer enquiries</Link>}
        {page*20<enquiries.total&&page<9999&&<Link className="wpe-button" href={pageLink(page+1)}>Older enquiries</Link>}
      </nav>}
    </section>
  </PublicShell>;
}
