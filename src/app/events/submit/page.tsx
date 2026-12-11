import type { Metadata } from "next";
import Link from "next/link";
import { signedInAccount } from "@/lib/control/http";
import { queryD1 } from "@/lib/supporters-db";
import { rolloutReady } from "@/lib/public-events/service";
import { eventTypes } from "@/lib/public-events/model";
import { saveListing } from "../../public-event-tools/actions";
import { Notice,PublicNav } from "../../public-event-tools/components";
import "../../public-event-tools/public-events.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Submit a community event",robots:{index:false}};
function ListingForm({row}:{row?:Record<string,unknown>}){
  return <form action={saveListing} className="wpe-form">
    {row&&<><input type="hidden" name="id" value={String(row.id)}/><input type="hidden" name="revision" value={String(row.revision)}/></>}
    <label>Event name<input name="title" autoComplete="off" required maxLength={100} defaultValue={String(row?.title??"")}/></label>
    <label>Start date<input type="date" name="date" required defaultValue={String(row?.event_date??"")}/></label>
    <label>Venue and city<input name="venue" required maxLength={130} defaultValue={String(row?.venue??"")}/></label>
    <label>Type<select name="type" defaultValue={String(row?.event_type??"tournament")}>{eventTypes.map(t=><option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}</select></label>
    <label>Official event or registration link<input name="website" type="url" placeholder="https://" required maxLength={500} defaultValue={String(row?.website??"")}/></label>
    <label className="wpe-check"><input type="checkbox" name="registration_open" defaultChecked={!!row?.registration_open}/> Registration is open</label>
    <div className="wpe-actions"><button className="wpe-button wpe-primary">{row?"Send changes for review":"Send for review"}</button>
    {row&&<button className="wpe-button" name="action" value="cancel" formNoValidate>Cancel listing</button>}</div>
  </form>;
}
export default async function SubmitEvent({searchParams}:{searchParams:Promise<{notice?:string}>}){
  const [q,ready,account]=await Promise.all([searchParams,rolloutReady().catch(()=>false),signedInAccount().catch(()=>null)]);
  const mine=ready&&account?await queryD1("SELECT * FROM wpu_community_listings WHERE owner=? ORDER BY updated_at DESC",[account]):[];
  return <main className="wpu-public"><PublicNav/><header className="wpe-lead"><h1>Submit a community event</h1><p>List an independent pickleball event. WPU reviews submissions before they appear on the calendar. Registration stays on your own site.</p></header>
    <Notice value={q.notice}/>
    {!ready?<p>Community submissions aren’t available yet.</p>:!account?<Link className="wpe-button wpe-primary" href="/join?from=community-event">Continue with WPU Passport</Link>:<>
      <section className="wpe-panel"><ListingForm/></section>
      <section className="wpe-stack"><h2>Your listings</h2>{mine.length===0&&<p>No submissions yet.</p>}
      {mine.map(x=><details className="wpe-panel" key={String(x.id)}><summary>{String(x.title)} · {String(x.state)}</summary>
        {!!x.review_note&&<p>{String(x.review_note)}</p>}
        {x.state!=="cancelled"&&<><p>Edits take this listing off the calendar until WPU reviews the new version.</p><ListingForm row={x}/></>}
      </details>)}</section>
    </>}
  </main>;
}
