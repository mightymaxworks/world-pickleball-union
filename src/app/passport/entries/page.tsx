
import {PublicCopy,PublicDate,PublicDivisionName,PublicEventField,PublicTimezone,PublicCourtName,PublicMatchDescription,PublicRegion} from "@/app/event-studio/public-locale";
import {PublicLocaleSurface} from "@/app/public-event-tools/public-locale-surface";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { signedInAccount } from "@/lib/control/http";
import {isEventSlug} from "@/lib/events/model";
import {getPublicEvent} from "@/lib/events/service";
import { entriesReady, entryPlayer, playerEntries } from "@/lib/entries/service";
import { WorkspaceStatus } from "../../workspace-ui/workspace";
import { playerCourtUpdates, playerMatchAssignments, publicResultLinks } from "@/lib/tournaments/service";
import { myNextMatch,previousTimeFor,type CardMatch } from "@/lib/tournaments/next-match-card";
import {playerTeamSchedules} from "@/lib/player-updates/team-source";
import { matchDay } from "@/lib/tournaments/match-day";
import { personalMatchLinks } from "@/lib/tournaments/personal-match-links";
import MatchDayTimes from "../../event-studio/match-day-times";
import RefreshSchedule from "./refresh-schedule";
import { registrationStatus } from "@/lib/entries/model";
import "../../event-studio/studio.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My tournament entries",robots:{index:false,follow:false}};
const entryAction=(status:string)=>status==="offered"?"Claim your place":status==="waitlisted"?"Check waitlist":status==="invited"?"Check partner invite":"View status";
async function nextBooking(bookings:CardMatch[]){
  if(!bookings.length)return undefined;
  await connection();
  return myNextMatch(bookings,Date.now());
}
export default async function MyEntries({searchParams}:{searchParams:Promise<{event?:string|string[]}>}){
  const query=await searchParams;
  // The scope is only a presentation filter after authentication, not authorization.
  const eventSlug=isEventSlug(query.event)?query.event:undefined;
  const publicEvent=eventSlug?await getPublicEvent(eventSlug).catch(()=>null):null;
  const selected=publicEvent?.programme;
  const account=await signedInAccount().catch(()=>null);
  const ready=await entriesReady().catch(()=>false);
  const player=account&&ready?await entryPlayer(account).catch(()=>null):null;
  const allEntries=player?await playerEntries(player.id):[];
  const entries=eventSlug?allEntries.filter(e=>e.eventSlug===eventSlug):allEntries;
  const confirmed=entries.filter(e=>e.status==="confirmed");
  const [results,assignments,updates,allTeamSchedule]=await Promise.all([
    publicResultLinks(confirmed).catch(()=>new Set<string>()),
    account?playerMatchAssignments(account,confirmed.map(e=>e.id)).catch(()=>null):null,
    account?playerCourtUpdates(account,confirmed.map(e=>e.id)).catch(()=>null):null,
    account?matchDay({account,role:"player"}).catch(()=>null):null,
  ]);
  const managed=account&&eventSlug?await playerTeamSchedules(account,eventSlug).catch(()=>null):[];
  const teamSchedule=managed?.[0]??(eventSlug&&allTeamSchedule?.slug!==eventSlug?null:allTeamSchedule);
  const eventTitle=(title:string)=>(selected?<PublicEventField draft={selected} field="title"/>:title);
  const divisionName=(name:string,id?:string)=><PublicDivisionName name={name} id={id??selected?.divisions.find(d=>d.name===name)?.id} copy={selected?.displayCopy}/>;
  const bookings:CardMatch[]=confirmed.flatMap(entry=>{
    const m=assignments?.get(entry.id);
    if(!m||!("time" in m)||results.has(entry.eventSlug+"/"+entry.divisionId))return [];
    const time={date:m.day,time:m.time,court:m.court};
    return [{...time,key:entry.id,slug:entry.eventSlug,event:entry.eventTitle,division:entry.name,
      timezone:m.timezone,active:m.status==="in-play",detail:m.detail,matchCode:m.matchCode,previous:previousTimeFor(time,updates?.get(entry.id)??[])}];
  });
  if(teamSchedule)for(const row of teamSchedule.rows){
    bookings.push({...row,matchCode:row.personalMatchCode,slug:teamSchedule.slug,event:teamSchedule.title,timezone:teamSchedule.timezone,active:row.status==="playing"});
  }
  const [next,matchLinks]=await Promise.all([nextBooking(bookings),personalMatchLinks(bookings)]);
  const ordered=[...entries].sort((a,b)=>{
    const key=(id:string)=>{
      const match=assignments?.get(id);
      return match&&"time" in match?(match.status==="in-play"?"0":"1")+match.day+match.time:"2";
    };
    return key(a.id).localeCompare(key(b.id));
  });
  return <main className="es"><div className="es-shell"><PublicLocaleSurface><section className="es-gate es-entry-loop">
    <Link href="/passport"><PublicCopy text={"Player Passport"}/></Link><h1><PublicCopy text={"My tournament entries"}/></h1><p><PublicCopy text={"See what’s confirmed and what needs your attention."}/></p>
    {account&&<div className="es-reg-actions"><Link className="es-primary" href="/passport/updates"><PublicCopy text="My updates"/></Link></div>}
    {eventSlug&&<section className="es-player-match wpu-entry-event-scope"><p><strong><PublicCopy text="Showing entries for this event"/></strong></p>{selected&&<h2><PublicEventField draft={selected} field="title"/></h2>}
      <div className="es-reg-actions"><Link className="es-secondary" href="/passport/entries"><PublicCopy text="All my entries"/></Link>{publicEvent&&<Link className="es-secondary" href={"/events/"+eventSlug}><PublicCopy text="Back to event"/></Link>}</div>
    </section>}
    {(confirmed.length>0||!!teamSchedule?.rows.length)&&<div className="es-reg-actions"><RefreshSchedule/></div>}
    {next&&<PublicRegion className="es-player-match wpu-next-match" label="My next match">
      <h2>{next.active?<PublicCopy text={"Your match is in play"}/>:<PublicCopy text={"My next match"}/>}</h2>
      <p><strong><time dateTime={next.date+"T"+next.time}>{next.time}</time> · <PublicCourtName value={next.court}/></strong></p>
      <p>{divisionName(next.division)} · {eventTitle(next.event)}</p>
      <p><PublicDate value={next.date}/> <PublicCopy text={"· Venue time ·"}/> <PublicTimezone value={next.timezone}/></p>
      {next.detail&&<p><PublicMatchDescription value={next.detail}/></p>}
      {next.previous&&<p><strong><PublicCopy text={"Schedule changed"}/></strong> <PublicCopy text={"· Was"}/> {next.previous.time} · <PublicCourtName value={next.previous.court}/>
        {next.previous.date!==next.date?<> · <PublicDate value={next.previous.date}/></>:""}</p>}
      <div className="es-reg-actions wpu-personal-match-actions">
        {matchLinks.get(next.key)&&<Link className="es-primary" href={matchLinks.get(next.key)!}><PublicCopy text={"View my match"}/></Link>}
        <Link className={matchLinks.has(next.key)?"es-secondary":"es-primary"} href={"/events/"+next.slug}><PublicCopy text={"View event"}/></Link>
      </div>
    </PublicRegion>}
    {managed===null&&<p role="status"><PublicCopy text="Team match schedule is temporarily unavailable. Refresh before relying on it."/></p>}
    {!!teamSchedule?.rows.length&&<PublicRegion label="My team match schedule"><h2><PublicCopy text={"My team matches"}/></h2>
      <p><PublicCopy text={"Upcoming team matches from"}/> {eventTitle(teamSchedule.title)} <PublicCopy text={"· Venue time ·"}/> <PublicTimezone value={teamSchedule.timezone}/></p>
      <MatchDayTimes rows={teamSchedule.rows} personal matchLinks={Object.fromEntries(teamSchedule.rows.filter(row=>matchLinks.has(row.key)).map(row=>[row.key,matchLinks.get(row.key)!]))}/>
      <Link href={"/events/"+teamSchedule.slug+"#match-day"}><PublicCopy text={"See all courts"}/></Link>
    </PublicRegion>}
    {confirmed.length>0&&assignments===null&&<p role="status"><PublicCopy text={"Court assignments are temporarily unavailable. Try refreshing the schedule."}/></p>}
    {!account?<Link className="es-primary" href={"/join?mode=login&from=passport-entries"+(eventSlug?"&event="+encodeURIComponent(eventSlug):"")}><PublicCopy text={"Sign in to WPU"}/></Link>:
      !ready?<p><PublicCopy text={"Tournament entries are temporarily unavailable."}/></p>:
      !entries.length&&!teamSchedule?.rows.length?<div><p><PublicCopy text={eventSlug?"You have no entries for this event.":"No tournament entries yet."}/></p><Link className="es-primary" href={eventSlug&&publicEvent?"/events/"+eventSlug:"/events"}><PublicCopy text={eventSlug&&publicEvent?"Back to event":"Find an event"}/></Link></div>:<ul className="es-entry-list">{ordered.map(entry=>{
      const match=assignments?.get(entry.id);
      const change=updates?.get(entry.id)?.[0];
      const verified=entry.status==="confirmed"&&results.has(entry.eventSlug+"/"+entry.divisionId);
      return <li key={entry.id}>
        <div><strong>{eventTitle(entry.eventTitle)}</strong><p>{divisionName(entry.name,entry.divisionId)}</p>
          <WorkspaceStatus tone={entry.status==="confirmed"?"ready":entry.status==="invited"||entry.status==="paying"||entry.status==="ready"?"attention":"neutral"}><PublicCopy text={registrationStatus[entry.status]}/></WorkspaceStatus></div>
        {change&&!verified&&<PublicRegion className="es-player-match" label="Schedule update">
          <h2><PublicCopy text={"Schedule update"}/></h2>
          <p><PublicCopy text={"Was"}/> {change.before.time} · <PublicCourtName value={change.before.court}/>{change.before.date!==change.after.date?<> · <PublicDate value={change.before.date}/></>:""}</p>
          <p><strong><PublicCopy text={"Now"}/> {change.after.time} · <PublicCourtName value={change.after.court}/> · <PublicDate value={change.after.date}/></strong></p>
        </PublicRegion>}
        {match&&!verified&&<PublicRegion className="es-player-match" label="Match schedule">
          <h2>{match.status==="in-play"?<PublicCopy text={"Match in play"}/>:<PublicCopy text={"Next match"}/>}</h2>
          {"time" in match?<><p><strong>{match.time} · <PublicCourtName value={match.court}/></strong></p>
            <p><PublicDate value={match.day}/> · <PublicTimezone value={match.timezone}/></p><p><PublicMatchDescription value={match.detail}/></p>
            {matchLinks.get(entry.id)&&<Link className="es-secondary wpu-personal-match-link" href={matchLinks.get(entry.id)!}><PublicCopy text={"View match"}/></Link>}</>:
            match.status==="awaiting-court"?<p><PublicMatchDescription value={match.detail}/> <PublicCopy text={"· Court and time not assigned yet."}/></p>:<p><PublicCopy text={"Waiting for the next fixture to be confirmed."}/></p>}
        </PublicRegion>}
        <div className="es-reg-actions">
          <Link className="es-secondary" href={"/events/"+entry.eventSlug+"/enter/"+entry.divisionId}><PublicCopy text={entryAction(entry.status)}/></Link>
          {verified&&
            <Link className="es-primary" href={"/events/"+entry.eventSlug+"/results/"+entry.divisionId}><PublicCopy text={"View verified results"}/></Link>}
        </div>
      </li>;})}</ul>}
  </section></PublicLocaleSurface></div></main>;
}


