
import {PublicCopy,PublicEventField,PublicNav,PublicDivisionName} from "@/app/event-studio/public-locale";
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
import {spectatorStage,stageLabels} from "@/lib/public-events/spectator-centre";
import EventHelp from "./event-help";
import WatchLink from "./watch-link";
import ReplayLink from "./replay-link";
import {publicReplay} from "@/lib/public-events/replay-service";
import {publicWatch} from "@/lib/public-events/media-coverage-service";
import CopyEventLink from "./copy-event-link";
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
export default async function EventPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{view?:string;match?:string|string[];division?:string|string[]}>}) {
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
    return <PublicShell localized><div className="wpe-programme">
      <p><PublicCopy text={communityTypes[setup.kind]}/> · {event.organiser}</p>
      <PublicProgramme event={event} slug={slug} artwork={<figure className="wpe-public-art">
        <EventImage src={presentation?.has_cover===1?"/events/"+slug+"/cover":null} variant="banner"/>
      </figure>} publicActions={<nav className="wpe-actions"><a className="wpe-button wpe-primary" href="#community-registration"><PublicCopy text={"Attend this event"}/></a></nav>}/>
      {(setup.detail||setup.arrival)&&<section className="es-connected-surface"><h2><PublicCopy text={"Plan your visit"}/></h2>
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
  if(display)return <PublicShell localized><div className="wpe-programme">{event.testEvent&&<p><PublicCopy text={"WPU acceptance test event"}/></p>}<h1><PublicEventField draft={event.programme} field="title"/></h1><MatchDayView schedule={schedule} programme={event.programme} display initialMatch={initialMatch}/></div></PublicShell>;
  const [registrations,resultIds,presentation,teams]=await Promise.all([(async()=>await entriesReady()?publicRegistration(slug):[])().catch(()=>[]),Promise.all([publicResultIds(slug),publicRotationResultIds(slug)]).then(ids=>[...new Set(ids.flat())]).catch(()=>[]),publicPresentation(slug).catch(()=>null),event.testEvent?publicTeamResult(slug):undefined]);
  const coverage=supportsSchedule?await publicWatch(slug,"en").catch(()=>null):null;
  const replay=supportsSchedule?await publicReplay(slug,"en").catch(()=>null):null;
  const hasResults=resultIds.length>0||!!teams;
  const accepting=registrations.some(r=>r.accepting&&!r.external);
  const stage=spectatorStage({accepting,rows:schedule?.rows??[],hasWindows:!!schedule?.programmeWindows.length,hasResults});
  const next=stage==="registration"?"enter":stage==="results"?"results":"schedule";
  const initialDivision=typeof filters.division==="string"?event.programme.divisions.find(d=>d.id===filters.division)?.id:undefined;
  const publishedResultIds=teams?[...resultIds,teams.result.division]:resultIds;
  const publishedDivisions=event.programme.divisions.filter(d=>publishedResultIds.includes(d.id));
  const scheduledDivisionIds=event.programme.divisions.filter(d=>schedule?.rows.some(r=>r.division===d.name)).map(d=>d.id);
  const results=!!publishedDivisions.length&&<section id="event-results" className="wpe-results-index" aria-labelledby="event-results-title"><h2 id="event-results-title"><PublicCopy text="Verified results"/></h2><p><PublicCopy text="Results confirmed and published by the organiser."/></p><div className="wpe-results-links">{publishedDivisions.map(d=><Link key={d.id} className="wpe-button" href={"/events/"+slug+"/results/"+d.id}><PublicDivisionName id={d.id} name={d.name} copy={event.programme.displayCopy}/> <span aria-hidden="true">›</span></Link>)}</div></section>;
  const matchSection=supportsSchedule?<div id={!schedule?"match-day":undefined}><MatchDayView programme={event.programme} schedule={schedule} initialMatch={initialMatch} initialDivision={initialDivision}/></div>:undefined;
  return <PublicShell localized>
    <Link className="wpe-inline" href="/events"><PublicCopy text={"All events"}/></Link>
    {event.testEvent&&<p role="status"><PublicCopy text={"WPU acceptance test event · no official ranking points"}/></p>}
    <div className="wpe-programme">
      <PublicProgramme event={event} registrations={registrations} resultIds={publishedResultIds} slug={slug} spectatorLayout heroStatus={stageLabels[stage]} scheduledDivisionIds={scheduledDivisionIds} hasMatchDay={supportsSchedule} matchDay={stage==="results"&&!initialMatch&&!initialDivision?<>{results}{matchSection}</>:<>{matchSection}{results}</>} teamFormatLabel={host&&event.testEvent?(teams?teamFormats[teams.result.format]:"Team entry by organiser invitation"):undefined}
        artwork={<figure className="wpe-public-art"><EventImage src={presentation?.has_cover===1?"/events/"+slug+"/cover":null} variant="banner"/>{presentation?.has_cover===1&&presentation?.public_source==="illustration"&&<figcaption><PublicCopy text={"AI-generated event illustration"}/></figcaption>}</figure>}
        publicActions={<PublicNav label="Event services" className="wpe-actions">{accepting&&<a className={"wpe-button"+(next==="enter"?" wpe-primary":"")} href="#event-divisions"><PublicCopy text={"See registration options"}/></a>}
          {!!publishedDivisions.length&&<a className={"wpe-button"+(next==="results"?" wpe-primary":"")} href="#event-results"><PublicCopy text={"Results"}/></a>}
          {!!coverage?.courts.length&&<WatchLink slug={slug}/>}
          {!!replay?.replays.length&&<ReplayLink slug={slug}/>}
          {supportsSchedule&&<a className={"wpe-button"+(next==="schedule"?" wpe-primary":"")} href="#match-day"><PublicCopy text={"Matches"}/></a>}
          {event.programme.divisions.length>0&&!accepting&&<a className="wpe-button" href="#event-divisions"><PublicCopy text="Competitions"/></a>}
          <Link className="wpe-button" href={"/passport/entries?event="+encodeURIComponent(slug)}><PublicCopy text={"My entries"}/></Link>
          {presentation?.public_recruit===1&&<Link className="wpe-button" href={"/officiating?event="+slug}><PublicCopy text={"Volunteer to officiate"}/></Link>}<CopyEventLink slug={slug}/></PublicNav>}/>
      {event.programme.divisions.length>0&&<EventHelp slug={slug} accepting={accepting} hasSchedule={supportsSchedule} hasResults={!!publishedDivisions.length}/>}
    </div>
  </PublicShell>;
}

