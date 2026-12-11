import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { caseIdPattern,signedInAccount } from "@/lib/control/http";
import { getEvent } from "@/lib/events/service";
import { displayDate } from "@/lib/events/model";
import { editablePresentation,organiserScope,rolloutReady } from "@/lib/public-events/service";
import { queryD1 } from "@/lib/supporters-db";
import { savePresentation } from "../../../public-event-tools/actions";
import { Notice } from "../../../public-event-tools/components";
import "../../../public-event-tools/public-events.css";
export const dynamic="force-dynamic";
export const metadata={title:"Public page presentation",robots:{index:false,follow:false}};
export default async function Presentation({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{notice?:string}>}){
  const [{id},q,account,ready]=await Promise.all([params,searchParams,signedInAccount().catch(()=>null),rolloutReady().catch(()=>false)]);
  const event=account&&caseIdPattern.test(id)?await getEvent(account,id).catch(()=>null):null;
  if(!event||!account)notFound();
  const p=ready?await editablePresentation(account,id,true):null;
  const interests=p?await queryD1(`SELECT i.created_at, a.state,a.credential,a.requested_role,
    (SELECT email_normalized FROM wpu_auth_emails WHERE account_id=i.account_id AND verified_at IS NOT NULL ORDER BY verified_at DESC LIMIT 1) email
    FROM wpu_studio_events e JOIN wpu_official_event_interest i ON i.event_id=e.id
    JOIN wpu_official_applications a ON a.account_id=i.account_id
    WHERE e.id=? AND ${organiserScope} ORDER BY i.created_at DESC`,[id,account]):[];
  const revision=String(p?.revision??0);
  return <main className="wpu-public"><Link className="wpe-inline" href="/event-studio">Back to Event Studio</Link>
    <header className="wpe-lead"><p className="wpe-kicker">Event Studio · Public page</p><h1>{event.draft.title||"Public page presentation"}</h1><p>{event.draft.date&&displayDate(event.draft.date)} · {event.draft.venue}</p></header>
    <Notice value={q.notice}/>
    {!p?<p>The presentation editor isn’t available yet.</p>:<>
    <section className="wpe-panel wpe-stack"><h2>Cover preview</h2><div className="wpe-cover">
      {typeof p.cover==="string"?<Image alt="" unoptimized src={"data:"+p.cover} width={960} height={300}/>:<span>WPU · PICKLEBALL EVENTS</span>}</div>
      <p>{p.draft_source==="illustration"?"AI-generated illustration":p.draft_source==="upload"?"Uploaded event cover":"Default WPU cover"} · {p.revision&&p.public_revision===p.revision?"Published presentation":"Private preview"}</p>
      <form action={savePresentation} className="wpe-form">
        <input name="id" type="hidden" value={id}/><input name="revision" type="hidden" value={revision}/>
        <label>Upload a cover (JPEG, PNG or WebP, up to 700 KB)<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"/></label>
        <label>Optional visual direction for AI<textarea name="brief" maxLength={280} rows={2} placeholder="For example, a night tournament with stadium lights."/></label>
        <label className="wpe-check"><input type="checkbox" name="recruit" defaultChecked={p.draft_recruit===1}/> Invite officials to volunteer on the public event page</label>
        <div className="wpe-actions"><button className="wpe-button wpe-primary" name="action" value="save">Save draft</button>
        <button className="wpe-button" name="action" value="generate">Generate AI cover</button>
        {p.has_cover===1&&<button className="wpe-button" name="action" value="reset">Use WPU cover</button>}</div>
      </form>
      {p.published!==null?<div className="wpe-actions"><form action={savePresentation}><input name="id" type="hidden" value={id}/><input name="revision" type="hidden" value={revision}/>
        <button className="wpe-button wpe-primary" name="action" value="publish" disabled={!p.revision||p.public_revision===p.revision}>Publish saved presentation</button></form>
        <Link className="wpe-inline" href={"/events/"+event.slug}>View public page</Link></div>:<p>Publish the event in Event Studio first. This editor never opens registration or starts the tournament.</p>}
    </section>
    <section className="wpe-panel wpe-stack"><h2>Officials who volunteered</h2>{interests.length===0?<p>No expressions of interest yet.</p>:
      <ul>{interests.map((x,i)=><li key={String(x.email??i)}>{String(x.email??"WPU Passport applicant")} · {x.state==="approved"?(x.credential==="referee"?"Referee":"Score Reporter"):x.state==="pending"?"Under review":"Not approved"}</li>)}</ul>}
      <p>Volunteering does not give a person access to score any match. Make assignments in Event Studio.</p>
    </section></>}
  </main>;
}
