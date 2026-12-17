import Link from "next/link";
import { timeText } from "@/lib/scheduling/planner";
import { displayDate } from "@/lib/events/model";
import type { matchDay } from "@/lib/tournaments/match-day";
import MatchDayTimes from "../../event-studio/match-day-times";
import RefreshSchedule from "../../passport/entries/refresh-schedule";

export default function MatchDayView({schedule,display=false}:{schedule:Awaited<ReturnType<typeof matchDay>>;display?:boolean}){
  if(!schedule)return <p role="status">The match schedule is temporarily unavailable. Try refreshing.</p>;
  const allRows=schedule.rows;
  const days=[...new Set(allRows.map(r=>r.date))];
  const courtBoards=(day:string)=>{
    const byCourt=new Map<string,typeof allRows>();
    for(const row of allRows.filter(r=>r.date===day)){
      const entries=byCourt.get(row.court);
      if(entries)entries.push(row);else byCourt.set(row.court,[row]);
    }
    return [...byCourt].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([court,rows])=>{
      const active=rows.filter(r=>r.status==="playing"),upcoming=rows.filter(r=>r.status==="scheduled"),finished=rows.filter(r=>r.status==="complete");
      const state=active.length?"In play":upcoming.length?"Upcoming":"Finished";
      return <article className="wpu-public-court" key={court} aria-label={court}>
        <header><h4>{court}</h4><span className="wpu-public-court-status" data-status={state}>{state}</span></header>
        {!!active.length&&<MatchDayTimes rows={active}/>}
        {!!upcoming.length&&<><h5>Up next</h5><MatchDayTimes rows={upcoming.slice(0,1)}/>
          {upcoming.length>1&&<details><summary>{upcoming.length-1} later {upcoming.length===2?"match":"matches"}</summary><MatchDayTimes rows={upcoming.slice(1)}/></details>}</>}
        {!!finished.length&&<details open={!active.length&&!upcoming.length}><summary>{finished.length} finished {finished.length===1?"match":"matches"}</summary><MatchDayTimes rows={finished}/></details>}
      </article>;
    });
  };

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
    {!days.length&&!schedule.programmeWindows.length&&<p>Confirmed match times will appear here.</p>}
    {days.map(day=><section key={day}><h3>{displayDate(day)}</h3>
      {display?<div className="wpu-public-courts">{courtBoards(day)}</div>:<MatchDayTimes rows={schedule.rows.filter(r=>r.date===day)}/>}</section>)}
  </section>;
}
