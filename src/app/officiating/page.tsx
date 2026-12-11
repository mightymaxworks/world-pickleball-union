import type { Metadata } from "next";
import Link from "next/link";
import { isEventSlug } from "@/lib/events/model";
import { signedInAccount } from "@/lib/control/http";
import { queryD1 } from "@/lib/supporters-db";
import { publicPresentation,rolloutReady } from "@/lib/public-events/service";
import { getPublicEvent } from "@/lib/events/service";
import { applyOfficial } from "../public-event-tools/actions";
import { PublicShell } from "../public-event-tools/public-shell";
import { Notice } from "../public-event-tools/components";
import "../public-event-tools/public-events.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Become a WPU Official"};
const roleName=(value:unknown)=>value==="referee"?"Referee":"Score Reporter";
export default async function Officiating({searchParams}:{searchParams:Promise<{event?:string;notice?:string}>}){
  const [q,ready,account]=await Promise.all([searchParams,rolloutReady().catch(()=>false),signedInAccount().catch(()=>null)]);
  const slug=isEventSlug(q.event)?q.event:"";
  const presentation=ready&&slug?await publicPresentation(slug):null;
  const recruiting=presentation?.public_recruit===1;
  const event=recruiting?await getPublicEvent(slug):null;
  const [applications,interests]=ready&&account?await Promise.all([
    queryD1("SELECT * FROM wpu_official_applications WHERE account_id=?",[account]),
    queryD1(`SELECT e.slug,json_extract(e.published_json,'$.programme.title') title
      FROM wpu_official_event_interest i JOIN wpu_studio_events e ON e.id=i.event_id
      WHERE i.account_id=? AND e.published_json IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)
      ORDER BY i.created_at DESC`,[account])
  ]):[[],[]];
  const application=applications[0];
  const expressed=interests.some(x=>x.slug===slug);
  return <PublicShell><header className="wpe-lead"><p className="wpe-kicker">WPU Officiating</p><h1>{event?"Volunteer to officiate":"Become a WPU Official"}</h1>
    {event?<p>Volunteer to officiate at <Link className="wpe-inline" href={"/events/"+slug}>{event.programme.title}</Link>.</p>:
    slug?<p>This event isn’t recruiting through WPU right now. You can still apply to become a WPU Official.</p>:
    <p>Apply with your WPU Passport, whether you’re new to officiating or already accredited.</p>}
    </header>
    {!event&&<section className="wpe-card-grid wpe-stack" aria-label="Officiating roles">
      <article className="wpe-panel wpe-stack"><p className="wpe-kicker">Report match results</p><h2>Score Reporter</h2><p>Submit completed scores for matches an organiser assigns to you.</p></article>
      <article className="wpe-panel wpe-stack"><p className="wpe-kicker">Officiate a match</p><h2>Referee</h2><p>Apply for a separate credential to officiate matches. If already accredited, include the issuer and credential details.</p></article>
    </section>}
    <p className="wpe-muted">WPU reviews credentials. Event organisers assign matches separately.</p>
    <Notice value={q.notice}/>
    {!ready?<p>Applications aren’t available yet.</p>:!account?<Link className="wpe-button wpe-primary" href={"/join?from=official-application"+(event?"&event="+slug:"")}>Continue with WPU Passport</Link>:<section className="wpe-panel wpe-stack">
      {application&&<><h2>Your application</h2><p>{application.state==="approved"?"Approved · "+roleName(application.credential):application.state==="pending"?"Under review · "+roleName(application.requested_role):"Not approved"}</p>{!!application.review_note&&<p>{String(application.review_note)}</p>}</>}
      {(!application||application.state==="declined")&&<form action={applyOfficial} className="wpe-form">
        {event&&<input name="event" type="hidden" value={slug}/>}
        <label>How are you applying?<select name="pathway" defaultValue={String(application?.pathway??"new")}><option value="new">I’m new to officiating</option><option value="accredited">I already hold accreditation</option></select></label>
        <label>Role<select name="role" defaultValue={String(application?.requested_role??"score-reporter")}><option value="score-reporter">Score Reporter</option><option value="referee">Referee</option></select></label>
        <label>Experience or credentials<textarea name="experience" rows={4} maxLength={1800} defaultValue={String(application?.experience??"")} placeholder="If accredited, add the issuing body and credential details."/></label>
        <div><button className="wpe-button wpe-primary" name="action" value="apply">{event?"Apply and express interest":"Submit application"}</button></div>
      </form>}
      {event&&application&&application.state!=="declined"&&!expressed&&<form action={applyOfficial}><input type="hidden" name="event" value={slug}/><button className="wpe-button wpe-primary" name="action" value="volunteer">Express interest in this event</button></form>}
      {interests.length>0&&<><h2>Events you’ve volunteered for</h2><ul>{interests.map(x=><li key={String(x.slug)}><Link className="wpe-inline" href={"/events/"+x.slug}>{String(x.title)}</Link> · Interest recorded, not a match assignment</li>)}</ul></>}
      {application?.state==="approved"&&<Link className="wpe-inline" href="/event-studio/official">View assigned matches</Link>}
    </section>}
  </PublicShell>;
}
