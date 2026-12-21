import { communityReady, publicCommunity } from "@/lib/events/community-service";
import { signedInAccount } from "@/lib/control/http";
import { communityTypes } from "@/lib/events/community-event";
import CommunityRegistration from "./community-registration";
import { teamFormats } from "@/lib/team-events/tournament";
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
import {publicRotationResultIds} from "@/lib/tournaments/rotation-publication";
import { publicResultIds } from "@/lib/tournaments/service";
import { publicHostSchedule } from "@/lib/events/host-onboarding";
import { matchDay } from "@/lib/tournaments/match-day";
import MatchDayView from "./match-day-view";
import { publishedMatchCode } from "@/lib/tournaments/published-match-link";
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
    alternates:{canonical:"/events/"+slug},...(event.testEvent||event.programme.community?{robots:{index:false,follow:false}}:{})};
}
export default async function EventPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{view?:string;match?:string|string[]}>}) {
  const {slug}=await params;
  const event=await eventFor(slug);
  if (!event) notFound();
  if(event.programme.community){
    if(!await communityReady().catch(()=>false))notFound();
    const account=await signedInAccount().catch(()=>null);
    const registration=await publicCommunity(slug,account);
    if(!registration)notFound();
    const setup=event.programme.community;
    const presentation=await publicPresentation(slug).catch(()=>null);
    return <PublicShell><div className="wpe-programme">
      <p>{communityTypes[setup.kind]} · {event.organiser}</p>
      <PublicProgramme event={event} slug={slug} artwork={<figure className="wpe-public-art">
        <EventImage src={presentation?.has_cover===1?"/events/"+slug+"/cover":null} variant="banner"/>
      </figure>} publicActions={<nav className="wpe-actions"><a className="wpe-button wpe-primary" href="#community-registration">Attend this event</a></nav>}/>
      {(setup.detail||setup.arrival)&&<section className="es-connected-surface"><h2>Plan your visit</h2>
        {setup.detail&&<p>{setup.detail}</p>}{setup.arrival&&<p>{setup.arrival}</p>}</section>}
      <CommunityRegistration slug={slug} state={registration} signedIn={!!account}/>
    </div></PublicShell>;
  }
  const host=await publicHostSchedule(slug).catch(()=>false);
  const supportsSchedule=event.testEvent||host;
  const filters=await searchParams;
  const display=supportsSchedule&&filters.view==="courts";
  const initialMatch=supportsSchedule?publishedMatchCode(filters.match):undefined;
  const schedule=supportsSchedule?await matchDay({slug,host,hasTeam:event.programme.divisions.some(d=>d.kind==="team")}).catch(()=>null):null;
  if(display)return <PublicShell><div className="wpe-programme">{event.testEvent&&<p>WPU acceptance test event</p>}<h1>{event.programme.title}</h1><MatchDayView schedule={schedule} display initialMatch={initialMatch}/></div></PublicShell>;
  const [registrations,resultIds,presentation,teams]=await Promise.all([(async()=>await entriesReady()?publicRegistration(slug):[])().catch(()=>[]),Promise.all([publicResultIds(slug),publicRotationResultIds(slug)]).then(ids=>[...new Set(ids.flat())]).catch(()=>[]),publicPresentation(slug).catch(()=>null),event.testEvent?publicTeamResult(slug):undefined]);
  const hasResults=resultIds.length>0||!!teams;
  const accepting=registrations.some(r=>r.accepting&&!r.external);
  const playing=schedule?.rows.some(r=>r.status==="playing")??false;
  const upcoming=schedule?.rows.some(r=>r.status==="scheduled")??false;
  const next=playing?"schedule":accepting?"enter":upcoming?"schedule":hasResults?"results":"schedule";
  return <PublicShell>
    <Link className="wpe-inline" href="/events">All events</Link>
    {event.testEvent&&<p role="status">WPU acceptance test event · no official ranking points</p>}
    <div className="wpe-programme">
      <PublicProgramme event={event} registrations={registrations} resultIds={teams?[...resultIds,teams.result.division]:resultIds} slug={slug} hasMatchDay={!!schedule} teamFormatLabel={host&&event.testEvent?(teams?teamFormats[teams.result.format]:"Team entry by organiser invitation"):undefined}
        artwork={<figure className="wpe-public-art"><EventImage src={presentation?.has_cover===1?"/events/"+slug+"/cover":null} variant="banner"/>{presentation?.public_source==="illustration"&&<figcaption>AI-generated event illustration</figcaption>}</figure>}
        publicActions={<nav aria-label="Event services" className="wpe-actions">{accepting&&<a className={"wpe-button"+(next==="enter"?" wpe-primary":"")} href="#event-divisions">See registration options</a>}
          {hasResults&&supportsSchedule&&<a className={"wpe-button"+(next==="results"?" wpe-primary":"")} href="#event-divisions">Verified results</a>}
          {supportsSchedule&&<a className={"wpe-button"+(next==="schedule"?" wpe-primary":"")} href="#match-day">Match-day schedule</a>}
          <Link className="wpe-button" href="/passport/entries">My entries</Link>
          {presentation?.public_recruit===1&&<Link className="wpe-button" href={"/officiating?event="+slug}>Volunteer to officiate</Link>}</nav>}/>
      {supportsSchedule&&<div id={!schedule?"match-day":undefined}><MatchDayView schedule={schedule} initialMatch={initialMatch}/></div>}
    </div>
  </PublicShell>;
}
