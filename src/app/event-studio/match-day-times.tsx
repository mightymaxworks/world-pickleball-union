import Link from "next/link";
import { displayDate } from "@/lib/events/model";
import type { MatchDayRow } from "@/lib/tournaments/match-day";

const status={scheduled:"Upcoming",playing:"In play",complete:"Finished"} as const;
export default function MatchDayTimes({rows,personal=false,matchLinks}:{rows:MatchDayRow[];personal?:boolean;matchLinks?:Record<string,string>}){
  return <ul className="wpu-match-times">{rows.map(row=><li key={row.key}>
    <div><strong><time dateTime={row.date+"T"+row.time}>{row.time}</time> · {row.court}</strong>
      {row.publicLabel&&<span><strong>{row.publicLabel}</strong></span>}
      <span>{row.division}{row.detail?" · "+row.detail:""}</span>{row.matchCode&&<span>{row.matchCode}</span>}</div>
    <div><span>{status[row.status]}</span>{row.liveScore&&<span>{"Live score "+row.liveScore+" · Not a result"}</span>}{personal&&<span>{displayDate(row.date)}</span>}</div>
    {personal&&matchLinks?.[row.key]&&<Link className="es-secondary wpu-personal-match-link" href={matchLinks[row.key]}>View match</Link>}
    {personal&&row.previous&&<p><strong>Schedule changed</strong> · Was {row.previous.time} · {row.previous.court}
      {row.previous.date!==row.date?" · "+displayDate(row.previous.date):""}</p>}
  </li>)}</ul>;
}
