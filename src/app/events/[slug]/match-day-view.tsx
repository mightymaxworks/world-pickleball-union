import Link from "next/link";
import { displayDate } from "@/lib/events/model";
import type { matchDay } from "@/lib/tournaments/match-day";
import MatchDayTimes from "../../event-studio/match-day-times";
import RefreshSchedule from "../../passport/entries/refresh-schedule";

export default function MatchDayView({schedule,display=false}:{schedule:Awaited<ReturnType<typeof matchDay>>;display?:boolean}){
  if(!schedule)return <p role="status">The match schedule is temporarily unavailable. Try refreshing.</p>;
  const days=[...new Set(schedule.rows.map(r=>r.date))];
  return <section id="match-day" aria-labelledby="match-day-title" className={"wpu-match-day"+(display?" wpu-venue-board":"")}>
    <h2 id="match-day-title">{display?"Venue court board":"Match-day schedule"}</h2>
    <p>Venue time · {schedule.timezone.replaceAll("_"," ")}</p>
    <div className="wpe-actions"><RefreshSchedule auto={display}/>
      {display?<Link className="wpe-button" href={"/events/"+schedule.slug+"#match-day"}>Back to event</Link>:
        <Link className="wpe-button" href={"/events/"+schedule.slug+"?view=courts"}>Open venue court board</Link>}</div>
    {display&&<p>Updates every 20 seconds while this display is open.</p>}
    {!days.length&&<p>Confirmed match times will appear here.</p>}
    {days.map(day=><section key={day}><h3>{displayDate(day)}</h3>
      <MatchDayTimes rows={schedule.rows.filter(r=>r.date===day)}/></section>)}
  </section>;
}
