
import {PublicCopy,PublicDate,PublicDivisionName,PublicTimezone} from "@/app/event-studio/public-locale";
import type {EventDraft} from "@/lib/events/model";
import Link from "next/link";
import { timeText } from "@/lib/scheduling/planner";
import type { matchDay } from "@/lib/tournaments/match-day";
import PublicMatchSchedule from "./public-match-schedule";
import {refreshPublishedSchedule} from "@/lib/public-events/spectator-centre";
import RefreshSchedule from "../../passport/entries/refresh-schedule";
import DisplayLink from "./display-link";

export default function MatchDayView({schedule,display=false,initialMatch,initialDivision,programme}:{programme?:EventDraft;schedule:Awaited<ReturnType<typeof matchDay>>;display?:boolean;initialMatch?:string;initialDivision?:string}){
  if(!schedule)return <p role="status"><PublicCopy text={"The match schedule is temporarily unavailable. Try refreshing."}/></p>;
  // Keep identity and personal schedule data server-side. These are only the
  // fields that the published schedule already exposes as visible text.
  const rows=schedule.rows.map(({date,time,court,division,detail,matchCode,status,publicLabel,publicTeams,liveScore},index)=>({
    key:"published-"+index,date,time,court,division,detail,matchCode,status,publicLabel,publicTeams,liveScore,
  }));

  const divisionNames=Object.fromEntries((programme?.divisions??[]).map(d=>[d.name,d.id]));
  const refresh=refreshPublishedSchedule(rows,schedule.timezone);
  const selected=!initialMatch&&initialDivision?Object.keys(divisionNames).find(name=>divisionNames[name]===initialDivision):undefined;
  return <section id="match-day" aria-labelledby="match-day-title" className={"wpu-match-day"+(display?" wpu-venue-board":"")}>
    <h2 id="match-day-title">{display?<PublicCopy text={"Venue court board"}/>:<PublicCopy text={"Match-day schedule"}/>}</h2>
    <p><PublicCopy text={"Venue time ·"}/> <PublicTimezone value={schedule.timezone}/></p>
    <div className="wpe-actions"><RefreshSchedule auto={display||refresh}/><DisplayLink slug={schedule.slug}/>
      {display?<Link className="wpe-button" href={"/events/"+schedule.slug+"#match-day"}><PublicCopy text={"Back to event"}/></Link>:
        <Link className="wpe-button" href={"/events/"+schedule.slug+"?view=courts"}><PublicCopy text={"View courts"}/></Link>}</div>
    {!display&&refresh&&<p><PublicCopy text="Updates every 20 seconds while this schedule is open."/></p>}
    {display&&<p><PublicCopy text={"Updates every 20 seconds while this display is open."}/></p>}
    {schedule.programmeWindows.length>0&&<div>
      <h3><PublicCopy text={"Provisional programme"}/></h3>
      <p><PublicCopy text={"Playing windows are approximate. Individual match times will be published here."}/></p>
      <ul>{schedule.programmeWindows.map(w=><li key={w.division+":"+w.date}><strong><PublicDivisionName name={w.name} copy={programme?.displayCopy} id={w.division}/></strong> · <PublicDate value={w.date}/> · {timeText(w.start)}–{timeText(w.end)}</li>)}</ul>
    </div>}
    {!rows.length&&initialMatch&&<p role="status"><PublicCopy text={"This match is not currently on the published schedule."}/></p>}
    {!rows.length&&!initialMatch&&!schedule.programmeWindows.length&&<p><PublicCopy text={"Confirmed match times will appear here."}/></p>}
    {!!rows.length&&<PublicMatchSchedule key={initialMatch??selected??"all"} initialDivision={selected} rows={rows} divisionNames={divisionNames} copy={programme?.displayCopy} display={display} initialMatch={initialMatch}/>}
  </section>;
}

