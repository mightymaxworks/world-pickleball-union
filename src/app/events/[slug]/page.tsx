import { publicTeamResult } from "@/lib/team-events/public-results-service";
import type { Metadata } from "next";
import { EventImage } from "../../public-event-tools/event-image";
import { PublicShell } from "../../public-event-tools/public-shell";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { publicPresentation } from "@/lib/public-events/service";
import { eventStudioReady, getPublicEvent } from "@/lib/events/service";
import { entriesReady, publicRegistration } from "@/lib/entries/service";
import { publicResultIds } from "@/lib/tournaments/service";
import PublicProgramme from "../../event-studio/programme";
import "../../event-studio/studio.css";
import "../../public-event-tools/public-events.css";

export const dynamic="force-dynamic";
const eventFor=cache(async (slug:string)=>await eventStudioReady() ? getPublicEvent(slug) : null);

export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata> {
  const {slug}=await params;
  const event=await eventFor(slug);
  if (!event) return {title:"Event not found",robots:{index:false,follow:false}};
  return {title:event.programme.title,description:event.programme.description || "Hosted by "+event.organiser,
    alternates:{canonical:"/events/"+slug},...(event.testEvent?{robots:{index:false,follow:false}}:{})};
}
export default async function EventPage({params}:{params:Promise<{slug:string}>}) {
  const {slug}=await params;
  const event=await eventFor(slug);
  if (!event) notFound();
  const [registrations,resultIds,presentation,teams]=await Promise.all([(async()=>await entriesReady()?publicRegistration(slug):[])().catch(()=>[]),publicResultIds(slug).catch(()=>[]),publicPresentation(slug).catch(()=>null),event.testEvent?publicTeamResult(slug):undefined]);
  return <PublicShell>
    <Link className="wpe-inline" href="/events">All events</Link>
    {event.testEvent&&<p role="status">WPU acceptance test event · no official ranking points</p>}
    <div className="wpe-programme">
      <PublicProgramme event={event} registrations={registrations} resultIds={teams?[...resultIds,teams.result.division]:resultIds} slug={slug}
        artwork={<figure className="wpe-public-art"><EventImage src={presentation?.has_cover===1?"/events/"+slug+"/cover":null} variant="banner"/>{presentation?.public_source==="illustration"&&<figcaption>AI-generated event illustration</figcaption>}</figure>}
        publicActions={<nav aria-label="Event services" className="wpe-actions">{registrations.some(r=>r.accepting&&!r.external)&&<a className="wpe-button wpe-primary" href="#event-divisions">See registration options</a>}
          <Link className="wpe-button" href="/passport/entries">My entries</Link>
          {presentation?.public_recruit===1&&<Link className="wpe-button" href={"/officiating?event="+slug}>Volunteer to officiate</Link>}</nav>}/>
    </div>
  </PublicShell>;
}
