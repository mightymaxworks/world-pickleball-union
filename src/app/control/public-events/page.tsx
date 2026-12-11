import Link from "next/link";
import { headers } from "next/headers";
import { accessEmail,controlConfig } from "@/lib/control/access";
import { signedInAccount } from "@/lib/control/http";
import { queryD1 } from "@/lib/supporters-db";
import { rolloutReady,staffScope } from "@/lib/public-events/service";
import { externalLink } from "@/lib/public-events/model";
import { reviewSubmission } from "../../public-event-tools/actions";
import { Notice } from "../../public-event-tools/components";
import "../../public-event-tools/public-events.css";
export const dynamic="force-dynamic";
export const metadata={title:"Public event and officiating review",robots:{index:false,follow:false}};
export default async function PublicReview({searchParams}:{searchParams:Promise<{notice?:string}>}){
  const config=controlConfig();
  const email=config?accessEmail((await headers()).get("cf-access-jwt-assertion"),config,"page"):null;
  const account=email?await signedInAccount().catch(()=>null):null;
  const [staff]=account&&email?await queryD1(`SELECT 1 WHERE ${staffScope}`,[account,email]):[];
  const ready=staff&&await rolloutReady();
  const [events,officials]=ready?await Promise.all([
    queryD1("SELECT * FROM wpu_community_listings WHERE state='pending' ORDER BY updated_at,id"),
    queryD1(`SELECT a.*, (SELECT group_concat(e.slug, ', ') FROM wpu_official_event_interest i JOIN wpu_studio_events e ON e.id=i.event_id
      WHERE i.account_id=a.account_id) interests,
      (SELECT email_normalized FROM wpu_auth_emails WHERE account_id=a.account_id AND verified_at IS NOT NULL ORDER BY verified_at DESC LIMIT 1) email
      FROM wpu_official_applications a WHERE a.state='pending' ORDER BY a.updated_at,a.account_id`),
  ]):[[],[]];
  return <main className="wpu-public"><Link className="wpe-inline" href="/control">Back to WPU Control</Link><h1>Public event and officiating review</h1>
    <Notice value={(await searchParams).notice}/>
    {!staff?<p>WPU administrator access is required.</p>:!ready?<p>The review queues are not enabled.</p>:<>
      <section className="wpe-stack"><h2>Community event listings</h2>{events.length===0&&<p>No listings to review.</p>}
      {events.map(x=>{const url=externalLink(String(x.website));return <form action={reviewSubmission} className="wpe-form wpe-panel" key={String(x.id)}>
      <h3>{String(x.title)}</h3><p>{String(x.event_date)} · {String(x.venue)} · {String(x.event_type)}</p>
      {url&&<a className="wpe-inline" href={url} target="_blank" rel="noopener noreferrer">Check organiser’s website</a>}
      <input type="hidden" name="target" value={String(x.id)}/><input type="hidden" name="revision" value={String(x.revision)}/>
      <label>Note to organiser (optional)<textarea name="note" rows={2} maxLength={600}/></label>
      <div className="wpe-actions"><button className="wpe-button wpe-primary" name="action" value="community-approve">Approve listing</button><button className="wpe-button" name="action" value="community-decline">Decline listing</button></div></form>;})}
      </section>
      <section className="wpe-stack"><h2>Official applications</h2>{officials.length===0&&<p>No applications to review.</p>}
      {officials.map(x=><form action={reviewSubmission} className="wpe-form wpe-panel" key={String(x.account_id)}>
      <h3>{String(x.email??"WPU Passport applicant")}</h3><p>{x.pathway==="accredited"?"Already accredited":"New official"} · Requested {x.requested_role==="referee"?"Referee":"Score Reporter"}</p>
      {x.experience!==""&&<p>{String(x.experience)}</p>}{!!x.interests&&<p>Event interests · {String(x.interests)}</p>}
      <input type="hidden" name="target" value={String(x.account_id)}/><input type="hidden" name="updated" value={String(x.updated_at)}/>
      <label>Note to applicant (optional)<textarea name="note" rows={2} maxLength={600}/></label>
      <div className="wpe-actions"><button className="wpe-button wpe-primary" name="action" value="score-reporter">Approve as Score Reporter</button>
      <button className="wpe-button" name="action" value="referee">Approve as Referee</button>
      <button className="wpe-button" name="action" value="official-decline">Decline application</button></div></form>)}
      </section>
    </>}
  </main>;
}
