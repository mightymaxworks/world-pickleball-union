import Link from "next/link";
import { timeText } from "@/lib/scheduling/planner";
import { displayDate } from "@/lib/events/model";
import type { matchDay } from "@/lib/tournaments/match-day";
import PublicMatchSchedule from "./public-match-schedule";
import RefreshSchedule from "../../passport/entries/refresh-schedule";

export default function MatchDayView({schedule,display=false,initialMatch}:{schedule:Awaited<ReturnType<typeof matchDay>>;display?:boolean;initialMatch?:string}){
  if(!schedule)return <p role="status">The match schedule is temporarily unavailable. Try refreshing.</p>;
  // Keep identity and personal schedule data server-side. These are only the
  // fields that the published schedule already exposes as visible text.
  const rows=schedule.rows.map(({date,time,court,division,detail,matchCode,status,publicLabel,liveScore},index)=>({
    key:"published-"+index,date,time,court,division,detail,matchCode,status,publicLabel,liveScore,
  }));

  return <section id="match-day" aria-labelledby="match-day-title" className={"wpu-match-day"+(display?" wpu-venue-board":"")}>
    <h2 id="match-day-title">{display?"Venue court board":"Match-day schedule"}</h2>
    <p>Venue time · {schedule.timezone.replaceAll("_"," ")}</p>
    <div className="wpe-actions"><RefreshSchedule auto={display}/>
      {display?<Link className="wpe-button" href={"/events/"+schedule.slug+"#match-day"}>Back to event</Link>:
        <Link className="wpe-button" href={"/events/"+schedule.slug+"?view=courts"}>Open venue court board</Link>}</div>
    {display&&<p>Updates every 20 seconds while this display is open.</p>}
    {schedule.programmeWindows.length>0&&<div>
      <h3>Provisional programme</h3>
      <p>Playing windows are approximate. Individual match times will be published here.</p>
      <ul>{schedule.programmeWindows.map(w=><li key={w.division+":"+w.date}><strong>{w.name}</strong> · {displayDate(w.date)} · {timeText(w.start)}–{timeText(w.end)}</li>)}</ul>
    </div>}
    {!rows.length&&initialMatch&&<p role="status">This match is not currently on the published schedule.</p>}
    {!rows.length&&!initialMatch&&!schedule.programmeWindows.length&&<p>Confirmed match times will appear here.</p>}
    {!!rows.length&&<PublicMatchSchedule key={initialMatch??"all"} rows={rows} display={display} initialMatch={initialMatch}/>}
  </section>;
}
