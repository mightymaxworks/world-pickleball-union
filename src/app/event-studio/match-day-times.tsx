import {PublicCopy,PublicDate,PublicLiveScore,PublicDivisionName,PublicCourtName,PublicMatchDescription} from "./public-locale";
import Link from "next/link";
import {localizedDivisionName} from "@/lib/events/display-copy";
import {publicText,publicMatchDetail,publicCourtName} from "@/lib/waypoint/public-messages";
import {roleText} from "@/lib/waypoint/role-messages";
import {formatWaypointDate,type WaypointLocale} from "@/lib/waypoint/locale";
import { displayDate } from "@/lib/events/model";
import type { MatchDayRow } from "@/lib/tournaments/match-day";

const status={scheduled:"Upcoming",playing:"In play",complete:"Finished"} as const;
export default function MatchDayTimes({rows,personal=false,matchLinks,locale,divisionLabelsReady=false}:{divisionLabelsReady?:boolean;rows:MatchDayRow[];personal?:boolean;matchLinks?:Record<string,string>;locale?:WaypointLocale}){
  const t=(s:string)=>locale?roleText(locale,s):<PublicCopy text={s}/>;
  const date=(s:string)=>locale==="zh-Hans"?formatWaypointDate(s,locale)??displayDate(s):locale==="en"?displayDate(s):<PublicDate value={s}/>;
  return <ul className="wpu-match-times">{rows.map(row=><li key={row.key}>
    <div><strong><time dateTime={row.date+"T"+row.time}>{row.time}</time> · {locale?publicCourtName(locale,row.court):<PublicCourtName value={row.court}/>}</strong>
      {row.publicLabel&&<span><strong>{locale==="zh-Hans"&&row.publicTeams?row.publicTeams.join(" 对阵 "):row.publicLabel}</strong></span>}
      <span>{divisionLabelsReady?row.division:locale?localizedDivisionName(row.division,locale):<PublicDivisionName name={row.division}/>}{row.detail&&<> · {locale?(divisionLabelsReady?publicMatchDetail(locale,row.detail):publicText(locale,row.detail)):<PublicMatchDescription value={row.detail}/>}</>}</span>{row.matchCode&&<span>{row.matchCode}</span>}</div>
    <div><span>{t(status[row.status])}</span>{row.liveScore&&<span>{locale?roleText(locale,"Live score")+" "+row.liveScore+" · "+roleText(locale,"Not a result"):<PublicLiveScore score={row.liveScore}/>}</span>}{personal&&<span>{date(row.date)}</span>}</div>
    {personal&&matchLinks?.[row.key]&&<Link className="es-secondary wpu-personal-match-link" href={matchLinks[row.key]}>{t("View match")}</Link>}
    {personal&&row.previous&&<p><strong>{t("Schedule changed")}</strong> · {t("Was")} {row.previous.time} · {locale?publicCourtName(locale,row.previous.court):<PublicCourtName value={row.previous.court}/>}
      {row.previous.date!==row.date?<> · {date(row.previous.date)}</>:""}</p>}
  </li>)}</ul>;
}


