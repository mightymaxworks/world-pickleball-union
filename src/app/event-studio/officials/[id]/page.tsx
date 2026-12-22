
import {RoleCopy} from "../../role-locale";
import Link from "next/link";
import { notFound } from "next/navigation";
import { caseIdPattern,signedInAccount } from "@/lib/control/http";
import { getEvent } from "@/lib/events/service";
import { editablePresentation,organiserScope,rolloutReady } from "@/lib/public-events/service";
import { queryD1 } from "@/lib/supporters-db";
import { setEventRecruitment } from "../../../public-event-tools/actions";
import { Notice } from "../../../public-event-tools/components";
import {StudioLocaleProvider} from "../../studio-locale";
import { StudioBrand,studioLocaleConfig } from "../../studio-brand";
import "../../../public-event-tools/public-events.css";
import "../../studio.css";

export const dynamic="force-dynamic";
export const metadata={title:"Event officials",robots:{index:false,follow:false}};
export default async function EventOfficials({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{notice?:string}>}){
  const [{id},q,account,ready]=await Promise.all([params,searchParams,signedInAccount().catch(()=>null),rolloutReady().catch(()=>false)]);
  const event=account&&caseIdPattern.test(id)?await getEvent(account,id).catch(()=>null):null;
  if(!event||!account)notFound();
  const [p,interests]=ready?await Promise.all([editablePresentation(account,id),
    queryD1(`SELECT a.account_id, a.state,a.credential,a.requested_role,
      (SELECT email_normalized FROM wpu_auth_emails WHERE account_id=i.account_id AND verified_at IS NOT NULL ORDER BY verified_at DESC LIMIT 1) email
      FROM wpu_studio_events e JOIN wpu_official_event_interest i ON i.event_id=e.id
      JOIN wpu_official_applications a ON a.account_id=i.account_id
      WHERE e.id=? AND ${organiserScope} ORDER BY i.created_at DESC`,[id,account])]):[null,[]];
  const recruiting=p?.public_recruit===1;
  const published=event.publishedRevision!==null;
  return <><StudioBrand/><main className="wpu-public"><StudioLocaleProvider config={studioLocaleConfig()}>
    <Link className="wpe-inline" href={"/event-studio?event="+id}><RoleCopy text="Back to event setup"/></Link>
    <header className="wpe-lead"><p className="wpe-kicker"><RoleCopy text="Event Studio ·"/> {event.draft.title||<RoleCopy text="Untitled event"/>}</p>
      <h1><RoleCopy text="Officials"/></h1><p><RoleCopy text="Recruit volunteers and find the match assignment tools for this event."/></p></header>
    <Notice value={q.notice} localized/>
    {!p?<p><RoleCopy text="Event recruitment isn’t available yet."/></p>:<div className="wpe-card-grid">
      <section className="wpe-panel wpe-stack"><h2><RoleCopy text="Recruitment"/></h2><p className="wpe-tag">{recruiting&&published?<RoleCopy text="Open"/>:<RoleCopy text="Closed"/>}</p>
        {!published?<p><RoleCopy text="Publish the event page before inviting volunteers."/></p>:<>
          <p>{recruiting?<RoleCopy text="People can volunteer from the public event page."/>:<RoleCopy text="Open recruitment to add a volunteer link to the public event page."/>}</p>
          <form className="wpe-actions" action={setEventRecruitment}><input name="id" type="hidden" value={id}/>
            <button className="wpe-button wpe-primary" name="action" value={recruiting?"close":"open"}>{recruiting?<RoleCopy text="Close recruitment"/>:<RoleCopy text="Open recruitment"/>}</button>
            {recruiting&&<Link className="wpe-inline" href={"/officiating?event="+event.slug}><RoleCopy text="View volunteer page"/></Link>}
          </form></>}
        <p className="wpe-muted"><RoleCopy text="This does not publish artwork or open player registration."/></p>
      </section>
      <section className="wpe-panel wpe-stack"><h2><RoleCopy text="Volunteers"/></h2>
        {interests.length===0?<p><RoleCopy text="No volunteers yet."/></p>:<ul>{interests.map(x=><li key={String(x.account_id)}>
          {x.email?String(x.email):<RoleCopy text="WPU Passport applicant"/>} · {x.state==="approved"?(x.credential==="referee"?<RoleCopy text="Referee"/>:<RoleCopy text="Score Reporter"/>):x.state==="pending"?<RoleCopy text="Under review"/>:<RoleCopy text="Not approved"/>}</li>)}</ul>}
        <p><RoleCopy text="Volunteers aren’t assigned automatically. Use the match controls in the Live desk to assign an official."/></p>
        <div><Link className="wpe-button" href={"/event-studio?event="+id+"&step=live"}><RoleCopy text="Open Live desk"/></Link></div>
      </section>
    </div>}
  </StudioLocaleProvider></main></>;
}

