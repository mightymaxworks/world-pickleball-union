import type { Metadata } from "next";
import Link from "next/link";
import { signedInAccount } from "@/lib/control/http";
import { queryD1 } from "@/lib/supporters-db";
import { rolloutReady } from "@/lib/public-events/service";
import { PublicShell } from "../../public-event-tools/public-shell";
import { ListingForm } from "./listing-form";
import { Notice } from "../../public-event-tools/components";
import "../../public-event-tools/public-events.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Submit a community event",robots:{index:false}};
export default async function SubmitEvent({searchParams}:{searchParams:Promise<{notice?:string}>}){
  const [q,ready,account]=await Promise.all([searchParams,rolloutReady().catch(()=>false),signedInAccount().catch(()=>null)]);
  const mine=ready&&account?await queryD1("SELECT * FROM wpu_community_listings WHERE owner=? ORDER BY updated_at DESC",[account]):[];
  return <PublicShell><Link className="wpe-inline" href="/events">All events</Link><header className="wpe-lead"><h1>Submit a community event</h1><p>List an independent pickleball event. WPU reviews submissions before they appear on the calendar. Registration stays on your own site.</p></header>
    <Notice value={q.notice}/>
    {!ready?<p>Community submissions aren’t available yet.</p>:!account?<Link className="wpe-button wpe-primary" href="/join?from=community-event">Continue with WPU Passport</Link>:<>
      <div className="wpe-actions wpe-stack"><a className="wpe-inline" href="#my-listings">My listings</a></div>
      <section className="wpe-panel"><ListingForm/></section>
      <section className="wpe-stack" id="my-listings"><h2>My listings</h2>{mine.length===0&&<p>No submissions yet.</p>}
      {mine.map(x=><details className="wpe-panel" key={String(x.id)}><summary>{String(x.title)} · {x.state==="pending"?"Under review":x.state==="approved"?"Published":x.state==="declined"?"Not approved":"Cancelled"}</summary>
        {!!x.review_note&&<p>{String(x.review_note)}</p>}
        {x.state!=="cancelled"&&<><p>Edits take this listing off the calendar until WPU reviews the new version.</p><ListingForm row={{id:String(x.id),revision:Number(x.revision),title:String(x.title),date:String(x.event_date),venue:String(x.venue),kind:String(x.event_type),website:String(x.website),open:!!x.registration_open,cover:typeof x.cover==="string"?"data:"+x.cover:undefined}}/></>}
      </details>)}</section>
    </>}
  </PublicShell>;
}
