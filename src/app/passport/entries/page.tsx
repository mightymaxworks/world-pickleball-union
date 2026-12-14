import type { Metadata } from "next";
import Link from "next/link";
import { signedInAccount } from "@/lib/control/http";
import { entriesReady, entryPlayer, playerEntries } from "@/lib/entries/service";
import { WorkspaceStatus } from "../../workspace-ui/workspace";
import { playerCourtUpdates, playerMatchAssignments, publicResultLinks } from "@/lib/tournaments/service";
import { displayDate } from "@/lib/events/model";
import { matchDay } from "@/lib/tournaments/match-day";
import MatchDayTimes from "../../event-studio/match-day-times";
import RefreshSchedule from "./refresh-schedule";
import { registrationStatus } from "@/lib/entries/model";
import "../../event-studio/studio.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My tournament entries",robots:{index:false,follow:false}};
const entryAction=(status:string)=>status==="offered"?"Claim your place":status==="waitlisted"?"Check waitlist":status==="invited"?"Check partner invite":"View status";
export default async function MyEntries(){
  const account=await signedInAccount().catch(()=>null);
  const ready=await entriesReady().catch(()=>false);
  const player=account&&ready?await entryPlayer(account).catch(()=>null):null;
  const entries=player?await playerEntries(player.id):[];
  const confirmed=entries.filter(e=>e.status==="confirmed");
  const [results,assignments,updates,teamSchedule]=await Promise.all([
    publicResultLinks(confirmed).catch(()=>new Set<string>()),
    account?playerMatchAssignments(account,confirmed.map(e=>e.id)).catch(()=>null):null,
    account?playerCourtUpdates(account,confirmed.map(e=>e.id)).catch(()=>null):null,
    account?matchDay({account,role:"player"}).catch(()=>null):null,
  ]);
  const ordered=[...entries].sort((a,b)=>{
    const key=(id:string)=>{
      const match=assignments?.get(id);
      return match&&"time" in match?(match.status==="in-play"?"0":"1")+match.day+match.time:"2";
    };
    return key(a.id).localeCompare(key(b.id));
  });
  return <main className="es"><div className="es-shell"><section className="es-gate es-entry-loop">
    <Link href="/passport">Player Passport</Link><h1>My tournament entries</h1><p>See what’s confirmed and what needs your attention.</p>
    {(confirmed.length>0||!!teamSchedule?.rows.length)&&<div className="es-reg-actions"><RefreshSchedule/></div>}
    {!!teamSchedule?.rows.length&&<section aria-label="My team match schedule"><h2>My team matches</h2>
      <p>Upcoming team matches from {teamSchedule.title} · Venue time · {teamSchedule.timezone.replaceAll("_"," ")}</p>
      <MatchDayTimes rows={teamSchedule.rows} personal/>
      <Link href={"/events/"+teamSchedule.slug+"#match-day"}>See all courts</Link>
    </section>}
    {confirmed.length>0&&assignments===null&&<p role="status">Court assignments are temporarily unavailable. Try refreshing the schedule.</p>}
    {!account?<Link className="es-primary" href="/join?mode=login&from=passport-entries">Sign in to WPU</Link>:
      !ready?<p>Tournament entries are temporarily unavailable.</p>:
      !entries.length&&!teamSchedule?.rows.length?<div><p>No tournament entries yet.</p><Link className="es-primary" href="/events">Find an event</Link></div>:<ul className="es-entry-list">{ordered.map(entry=>{
      const match=assignments?.get(entry.id);
      const change=updates?.get(entry.id)?.[0];
      const verified=entry.status==="confirmed"&&results.has(entry.eventSlug+"/"+entry.divisionId);
      return <li key={entry.id}>
        <div><strong>{entry.eventTitle}</strong><p>{entry.name}</p>
          <WorkspaceStatus tone={entry.status==="confirmed"?"ready":entry.status==="invited"||entry.status==="paying"||entry.status==="ready"?"attention":"neutral"}>{registrationStatus[entry.status]}</WorkspaceStatus></div>
        {change&&!verified&&<section className="es-player-match" aria-label="Schedule update">
          <h2>Schedule update</h2>
          <p>Was {change.before.time} · {change.before.court}{change.before.date!==change.after.date?" · "+displayDate(change.before.date):""}</p>
          <p><strong>Now {change.after.time} · {change.after.court} · {displayDate(change.after.date)}</strong></p>
        </section>}
        {match&&!verified&&<section className="es-player-match" aria-label="Match schedule">
          <h2>{match.status==="in-play"?"Match in play":"Next match"}</h2>
          {"time" in match?<><p><strong>{match.time} · {match.court}</strong></p>
            <p>{displayDate(match.day)} · {match.timezone.replaceAll("_"," ")}</p><p>{match.detail}</p></>:
            match.status==="awaiting-court"?<p>{match.detail} · Court and time not assigned yet.</p>:<p>Waiting for the next fixture to be confirmed.</p>}
        </section>}
        <div className="es-reg-actions">
          <Link className="es-secondary" href={"/events/"+entry.eventSlug+"/enter/"+entry.divisionId}>{entryAction(entry.status)}</Link>
          {verified&&
            <Link className="es-primary" href={"/events/"+entry.eventSlug+"/results/"+entry.divisionId}>View verified results</Link>}
        </div>
      </li>;})}</ul>}
  </section></div></main>;
}
