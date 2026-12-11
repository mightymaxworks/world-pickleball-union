import { StudioBrand } from "../../studio-brand";
import { EventImage } from "../../../public-event-tools/event-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { caseIdPattern,signedInAccount } from "@/lib/control/http";
import { getEvent } from "@/lib/events/service";
import { displayDate } from "@/lib/events/model";
import { editablePresentation,rolloutReady } from "@/lib/public-events/service";
import { savePresentation } from "../../../public-event-tools/actions";
import { Notice } from "../../../public-event-tools/components";
import "../../../public-event-tools/public-events.css";
import "../../studio.css";
export const dynamic="force-dynamic";
export const metadata={title:"Public page presentation",robots:{index:false,follow:false}};
export default async function Presentation({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{notice?:string}>}){
  const [{id},q,account,ready]=await Promise.all([params,searchParams,signedInAccount().catch(()=>null),rolloutReady().catch(()=>false)]);
  const event=account&&caseIdPattern.test(id)?await getEvent(account,id).catch(()=>null):null;
  if(!event||!account)notFound();
  const p=ready?await editablePresentation(account,id,true):null;
  const revision=String(p?.revision??0);
  return <><StudioBrand/><main className="wpu-public"><Link className="wpe-inline" href={"/event-studio?event="+id}>Back to event setup</Link>
    <header className="wpe-lead"><p className="wpe-kicker">Event Studio · {event.draft.title||"Untitled event"}</p><h1>Public page</h1><p>{event.draft.date&&displayDate(event.draft.date)} · {event.draft.venue}</p></header>
    <Notice value={q.notice}/>
    {!p?<p>The presentation editor isn’t available yet.</p>:<>
    <section className="wpe-panel wpe-stack"><h2>Cover preview</h2><EventImage src={typeof p.cover==="string"?"data:"+p.cover:null} variant="banner"/>
      <p className="wpe-muted">Artwork is optional. Without an image, your public page and calendar card show the approved WPU logo.</p>
      <p>{p.draft_source==="illustration"?"AI-generated illustration":p.draft_source==="upload"?"Uploaded event cover":"Default WPU cover"} · {p.revision&&p.public_revision===p.revision?"Published presentation":"Private preview"}</p>
      <form action={savePresentation} className="wpe-form">
        <input name="id" type="hidden" value={id}/><input name="revision" type="hidden" value={revision}/>
        <label>Upload a cover (JPEG, PNG or WebP, up to 700 KB)<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"/></label>
        <label>Optional visual direction for AI<textarea name="brief" maxLength={280} rows={2} placeholder="For example, a night tournament with stadium lights."/></label>
        <div className="wpe-actions"><button className="wpe-button wpe-primary" name="action" value="save">Save cover draft</button>
        <button className="wpe-button" name="action" value="generate">Generate AI cover</button>
        {p.has_cover===1&&<button className="wpe-button" name="action" value="reset">Use WPU logo</button>}</div>
      </form>
      {p.published!==null?<div className="wpe-actions"><form action={savePresentation}><input name="id" type="hidden" value={id}/><input name="revision" type="hidden" value={revision}/>
        <button className="wpe-button wpe-primary" name="action" value="publish" disabled={!p.revision||p.public_revision===p.revision}>Publish cover</button></form>
        <Link className="wpe-inline" href={"/events/"+event.slug}>View public page</Link></div>:<p>This preview is private. Go back to <Link className="wpe-inline" href={"/event-studio?event="+id}>event setup</Link> to publish the event page. Publishing a cover never opens registration or recruitment.</p>}
    </section>
    </>}
  </main></>;
}
