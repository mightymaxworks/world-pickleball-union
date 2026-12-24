import Link from "next/link";
import { redirect } from "next/navigation";
import { signedInAccount } from "@/lib/control/http";
import { competitionEnquiries,hostOnboardingReady,pendingHosts,tournamentDashboardReviewer } from "@/lib/events/host-onboarding";
import {approvedOrganisers,organiserApplicationsReady,pendingOrganiserApplications} from "@/lib/events/organiser-applications";
import LegacySection from "./legacy-section";
import OrganiserQueue from "./organiser-queue";
import {PublicCopy,PublicDate,PublicNav} from "@/app/event-studio/public-locale";
import { workspaceSignIn } from "@/lib/public-paths";
import ReviewHosts from "@/app/control/tournament-hosts/review";
import { PublicShell } from "@/app/public-event-tools/public-shell";
import "@/app/public-event-tools/public-events.css";
import "./tournament-admin.css";

export const dynamic="force-dynamic";
export const metadata={title:"Tournament admin | WPU",robots:{index:false,follow:false}};

function AdminHeading(){
  return <header className="wpe-lead">
    <p><Link className="wpe-inline" href="/workspaces"><PublicCopy text="Back to Workspaces"/></Link></p>
    <p className="wpe-kicker"><PublicCopy text="World Pickleball Union"/></p>
    <h1><PublicCopy text="Tournament admin"/></h1>
  </header>;
}

export default async function TournamentAdmin({searchParams}:PageProps<"/workspaces/tournament-admin">){
  const account=await signedInAccount().catch(()=>null);
  if(!account)redirect(workspaceSignIn);
  const reviewer=await tournamentDashboardReviewer(account).catch(()=>null);
  if(!reviewer)return <PublicShell localized><AdminHeading/><section className="wpe-panel wpe-stack">
    <h2><PublicCopy text="Approval access is required"/></h2>
    <p><PublicCopy text="Your WPU account does not have tournament approval access."/></p>
    <p><PublicCopy text="If you expected access, check that you are signed in with your WPU operations or platform administrator account."/></p>
  </section></PublicShell>;

  const q=await searchParams;
  const pageNumber=(raw:unknown)=>typeof raw==="string"&&/^[1-9][0-9]{0,3}$/.test(raw)?Number(raw):1;
  const page=pageNumber(q.enquiries),approvedPage=pageNumber(q.approved);
  const sections=[["review","Needs review"],["approved","Approved organisers"],["enquiries","Competition enquiries"],["history","Earlier pilot"]] as const;
  const view=sections.some(([key])=>q.view===key)?q.view:q.approved?"approved":q.enquiries?"enquiries":"review";
  const base="/workspaces/tournament-admin";
  const [ready,organiserReady,enquiries,approved]=await Promise.all([
    view==="history"&&hostOnboardingReady().catch(()=>false),
    view==="review"&&organiserApplicationsReady().catch(()=>false),
    view==="enquiries"?competitionEnquiries(reviewer,page).catch(()=>null):null,
    view==="approved"?approvedOrganisers(reviewer,approvedPage).catch(()=>null):null,
  ]);
  const [hosts,applications]=await Promise.all([ready?pendingHosts(reviewer).catch(()=>null):[],
    organiserReady?pendingOrganiserApplications(reviewer).catch(()=>null):[]]);
  const pageLink=(n:number)=>base+"?view=enquiries&enquiries="+n;
  const rosterLink=(n:number)=>base+"?view=approved&approved="+n;
  return <PublicShell localized><AdminHeading/>
    <LegacySection/>
    <PublicNav className="wpe-actions wpe-nav wta-navigation" label="Tournament admin sections">
      {sections.map(([key,label])=><Link key={key} className={"wpe-button"+(view===key?" wpe-primary":"")}
        href={base+"?view="+key} aria-current={view===key?"page":undefined}><PublicCopy text={label}/></Link>)}
    </PublicNav>
    {view==="review"&&<section className="wta-section wpe-stack" id="organiser-applications" aria-labelledby="wta-organisers">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-organisers"><PublicCopy text="Organiser applications"/></h2>
        <p><PublicCopy text="Review requests for Event Studio access. Approval gives the organiser their own workspace and does not create or publish a tournament."/></p>
        <p><Link className="wpe-inline" href="/workspaces/organiser-application"><PublicCopy text="Organiser application link"/></Link></p>
        {!organiserReady&&<p className="wpe-notice"><PublicCopy text="Organiser applications are not available yet."/></p>}
        {applications===null&&<p role="status"><PublicCopy text="Organiser applications couldn’t be loaded. Try refreshing the page."/></p>}
      </div>
      {organiserReady&&applications!==null&&<OrganiserQueue items={applications}/>}
    </section>}
    {view==="history"&&<section className="wpe-panel wpe-stack wta-section" id="host-applications">
      <h2><PublicCopy text="Earlier first-host pilot requests"/></h2>
      <p><PublicCopy text="These older requests were for specific draft events. New applications are reviewed under Needs review."/></p>
      {!ready?<p role="status"><PublicCopy text="Host applications are not open yet."/></p>:
        hosts===null?<p role="status"><PublicCopy text="Earlier requests couldn’t be loaded."/></p>:<ReviewHosts items={hosts} endpoint="/api/workspaces/tournament-admin" branded/>}
    </section>}
    {view==="approved"&&<section className="wta-section wpe-stack" id="approved-organisers" aria-labelledby="wta-approved">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-approved"><PublicCopy text="Approved organisers"/></h2>
        <p><PublicCopy text="People approved through Tournament admin, including the earlier first-host pilot. Access status reflects whether their account can still use the approved workspace."/></p>
        {approved===null?<p role="status"><PublicCopy text="The approved list couldn’t be loaded. Try refreshing the page."/></p>:
          !approved.rows.length?<p><PublicCopy text={approvedPage===1?"No organisers approved yet.":"No approvals on this page."}/></p>:null}
      </div>
      {!!approved&&approved.rows.length>0&&<div className="wpe-stack wta-approved-list">
        {approved.rows.map(row=><article className="wpe-panel wta-approved-row wta-enquiry" key={row.id}>
          <div><h3>{row.workspace}</h3><p>{row.person}</p><p className="wpe-muted"><PublicCopy text="Approved"/> <PublicDate value={row.approved}/>{row.legacy&&<> · <PublicCopy text="Earlier first-host pilot"/></>}</p></div>
          <p className="wpe-tag"><PublicCopy text={row.active?"Event Studio access active":"Event Studio access inactive"}/></p>
        </article>)}
      </div>}
      {!!approved&&(approvedPage>1||approved.hasMore)&&<PublicNav className="wpe-actions" label="Approved organiser pages">
        {approvedPage>1&&<Link className="wpe-button" href={rosterLink(approvedPage-1)}><PublicCopy text="Newer approvals"/></Link>}
        {approved.hasMore&&approvedPage<9999&&<Link className="wpe-button" href={rosterLink(approvedPage+1)}><PublicCopy text="Older approvals"/></Link>}
      </PublicNav>}
    </section>}
    {view==="enquiries"&&<section className="wta-section wpe-stack" id="competition-enquiries" aria-labelledby="wta-enquiries">
      <div className="wpe-panel wpe-stack">
        <h2 id="wta-enquiries"><PublicCopy text="Competition enquiries"/></h2>
        <p><PublicCopy text="These came through the public Competition Interest form. Share the organiser application link. They can link the enquiry after signing in with its verified email. An enquiry alone does not grant access."/></p>
        {enquiries===null?<p role="status"><PublicCopy text="Enquiries couldn’t be loaded. Try refreshing the page."/></p>:
          enquiries.total===0?<p><PublicCopy text="No pending competition enquiries."/></p>:
          <p><strong>{enquiries.total} <PublicCopy text={enquiries.total===1?"pending enquiry":"pending enquiries"}/></strong></p>}
      </div>
      {!!enquiries&&enquiries.rows.map(row=><article className="wpe-panel wpe-stack wta-enquiry" key={row.id}>
        <h3>{row.organisation}</h3>
        <p className="wpe-muted">{[row.country,row.interest].filter(Boolean).join(" · ")} · <PublicDate value={row.received}/></p>
        <details className="wpe-filter-box">
          <summary><PublicCopy text="Read enquiry from"/> {row.organisation}</summary>
          <div className="wta-enquiry-details">
            <p><strong><PublicCopy text="Contact"/></strong> {row.contact} · {row.email}</p>
            {row.date&&<p><strong><PublicCopy text="Proposed date"/></strong> <PublicDate value={row.date}/></p>}
            {row.message&&<p className="wta-message">{row.message}</p>}
          </div>
        </details>
      </article>)}
      {!!enquiries&&(page>1||page*20<enquiries.total)&&<PublicNav className="wpe-actions" label="Competition enquiry pages">
        {page>1&&<Link className="wpe-button" href={pageLink(page-1)}><PublicCopy text="Newer enquiries"/></Link>}
        {page*20<enquiries.total&&page<9999&&<Link className="wpe-button" href={pageLink(page+1)}><PublicCopy text="Older enquiries"/></Link>}
      </PublicNav>}
    </section>}
  </PublicShell>;
}
