import type { Metadata } from "next";
import Image from "next/image";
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
    alternates:{canonical:"/events/"+slug}};
}
export default async function EventPage({params}:{params:Promise<{slug:string}>}) {
  const {slug}=await params;
  const event=await eventFor(slug);
  if (!event) notFound();
  const [registrations,resultIds,presentation]=await Promise.all([(async()=>await entriesReady()?publicRegistration(slug):[])().catch(()=>[]),publicResultIds(slug).catch(()=>[]),publicPresentation(slug).catch(()=>null)]);
  return <main className="es">
    <header className="es-header"><Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/></Link><Link className="es-passport" href="/events">Events calendar</Link></header>
    <div className="es-shell">
      <div className="wpe-banner">
        <div className="wpe-cover">{presentation?.has_cover===1?
          <Image width={1200} height={360} src={"/events/"+slug+"/cover"} alt="" unoptimized/>:<span>WPU · PICKLEBALL EVENTS</span>}</div>
        {presentation?.public_source==="illustration"&&<p>AI-generated event illustration</p>}
        <nav aria-label="Event services" className="wpe-actions">{registrations.some(r=>r.accepting&&!r.external)&&<a className="wpe-button wpe-primary" href="#event-divisions">See registration options</a>}
        <Link className="wpe-button" href="/passport/entries">My entries</Link>
        {presentation?.public_recruit===1&&<Link className="wpe-button" href={"/officiating?event="+slug}>Volunteer to officiate</Link>}</nav>
      </div><PublicProgramme event={event} registrations={registrations} resultIds={resultIds} slug={slug}/></div>
    <footer className="es-footer">Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.</footer>
  </main>;
}
