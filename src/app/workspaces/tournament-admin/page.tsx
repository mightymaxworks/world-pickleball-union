import Link from "next/link";
import { redirect } from "next/navigation";
import { signedInAccount } from "@/lib/control/http";
import { competitionEnquiries,hostOnboardingReady,pendingHosts,tournamentDashboardReviewer } from "@/lib/events/host-onboarding";
import {approvedOrganisers,organiserApplicationsReady,pendingOrganiserApplications} from "@/lib/events/organiser-applications";
import OrganiserQueue from "./organiser-queue";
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

  const q=await searchParams;
  const pageNumber=(raw:unknown)=>typeof raw==="string"&&/^[1-9][0-9]{0,3}$/.test(raw)?Number(raw):1;
  const page=pageNumber(q.enquiries),approvedPage=pageNumber(q.approved);
  const [ready,organiserReady,enquiries]=await Promise.all([
    hostOnboardingReady().catch(()=>false),
    organiserApplicationsReady().catch(()=>false),
    competitionEnquiries(reviewer,page).catch(()=>null),
  ]);
  const [hosts,applications,approved]=await Promise.all([ready?pendingHosts(reviewer).catch(()=>null):[],
    organiserReady?pendingOrganiserApplications(reviewer).catch(()=>null):[],
    approvedOrganisers(reviewer,approvedPage).catch(()=>null)]);
  const pageLink=(n:number)=>"/workspaces/tournament-admin"+(n>1?"?enquiries="+n:"")+"#competition-enquiries";
  const rosterLink=(n:number)=>"/workspaces/tournament-admin"+(n>1?"?approved="+n:"")+"#approved-organisers";
  return <PublicShell><AdminHeading/>
    <nav className="wpe-actions wpe-nav" aria-label="Tournament admin sections">
      <a className="wpe-button wpe-primary" href="#organiser-applications">Organiser applications</a>
      <a className="wpe-button" href="#approved-organisers">Approved organisers</a>
      <a className="wpe-button" href="#competition-enquiries">Competition enquiries</a>
    </nav>
    <section className="wta-section wpe-stack" id="organiser-applications" aria-labelledby="wta-organisers">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-organisers">Organiser applications</h2>
        <p>Any verified WPU member can apply. Approval unlocks an Event Studio workspace. The organiser creates their own tournament after approval.</p>
        <p><Link className="wpe-inline" href="/workspaces/organiser-application">Organiser application link</Link></p>
        {!organiserReady&&<p className="wpe-notice">Organiser applications are not available yet.</p>}
        {applications===null&&<p role="status">Organiser applications couldn’t be loaded. Try refreshing the page.</p>}
      </div>
      {organiserReady&&applications!==null&&<OrganiserQueue items={applications}/>}
    </section>
    {(!organiserReady||ready)&&<details className="wpe-filter-box" id="host-applications"><summary>Earlier first-host pilot requests</summary>
      <p>The older pilot reviewed a specific draft. New organisers should use the application above.</p>
      {!ready?<p role="status">Host applications are not open yet.</p>:
        hosts===null?<p role="status">Earlier requests couldn’t be loaded.</p>:<ReviewHosts items={hosts} endpoint="/api/workspaces/tournament-admin" branded/>}
    </details>}
    <section className="wta-section wpe-stack" id="approved-organisers" aria-labelledby="wta-approved">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-approved">Approved organisers</h2>
        <p>People approved through Tournament admin, including the earlier first-host pilot. Access status reflects whether their account can still use the approved workspace.</p>
        {approved===null?<p role="status">The approved list couldn’t be loaded. Try refreshing the page.</p>:
          !approved.rows.length?<p>{approvedPage===1?"No organisers approved yet.":"No approvals on this page."}</p>:null}
      </div>
      {!!approved&&approved.rows.length>0&&<div className="wpe-card-grid">
        {approved.rows.map(row=><article className="wpe-panel wpe-stack wta-enquiry" key={row.id}>
          <h3>{row.workspace}</h3>
          <p>{row.person}</p>
          <p className="wpe-muted">Approved {displayDate(row.approved)}{row.legacy?" · Earlier first-host pilot":""}</p>
          <p className="wpe-tag">{row.active?"Event Studio access active":"Event Studio access inactive"}</p>
        </article>)}
      </div>}
      {!!approved&&(approvedPage>1||approved.hasMore)&&<nav className="wpe-actions" aria-label="Approved organiser pages">
        {approvedPage>1&&<Link className="wpe-button" href={rosterLink(approvedPage-1)}>Newer approvals</Link>}
        {approved.hasMore&&approvedPage<9999&&<Link className="wpe-button" href={rosterLink(approvedPage+1)}>Older approvals</Link>}
      </nav>}
    </section>
    <section className="wta-section wpe-stack" id="competition-enquiries" aria-labelledby="wta-enquiries">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-enquiries">Competition enquiries</h2>
        <p>These came through the public Competition Interest form. Share the organiser application link. They can link the enquiry after signing in with its verified email. An enquiry alone does not grant access.</p>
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
