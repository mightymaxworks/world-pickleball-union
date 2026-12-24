"use client";
import {usePassportLocale} from "./passport-locale";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import Link from "next/link";
import { disciplineLabel, type SportingRecord, type SportingResult, type Placement } from "@/lib/tournaments/sporting-record";

function ordinal(place:number){
  return place+(place%100>=11&&place%100<=13?"th":({1:"st",2:"nd",3:"rd"}[place%10]??"th"));
}
function finish({placement,locale}: {placement:Placement;locale:WaypointLocale}){
  if(locale==="zh-Hans"){
    if(placement.stage==="pools")return placement.pool+" · 小组赛第 "+placement.place+" 名";
    if(placement.stage==="final")return placement.place===1?"冠军":"亚军";
    return (placement.stage==="knockout"?"并列":"")+"第 "+placement.place+" 名";
  }
  if(placement.stage==="pools")return ordinal(placement.place)+" in "+placement.pool+" · Pool stage";
  if(placement.stage==="final")return placement.place===1?"Champion":"Runner-up";
  return (placement.stage==="knockout"?"Tied ":"")+ordinal(placement.place)+" place";
}
export function CompetitionResultSummary({event,division,date,partner,placement,incomplete}:{event:string;division:string;date?:string;partner?:string;placement?:Placement;incomplete?:string}){
  const {t,locale}=usePassportLocale();
  return <><strong>{event}</strong>
    <p>{division}{date&&<> · <time dateTime={date}>{new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-GB",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(date))}</time></>}</p>
    <p><b>{placement?finish({placement,locale}):incomplete?t(incomplete):null}</b>{partner&&<> · {t("With")} {partner}</>}</p></>;
}
function Cards({records}:{records:SportingResult[]}){
  const {t,locale}=usePassportLocale();
  return <ul className="pp-competition-results">{records.map(item=><li key={item.eventSlug+"/"+item.divisionId}>
    <CompetitionResultSummary {...item}/>
    {item.award&&<details><summary>{item.award.points} {t("provisional points")} · {item.award.counted?t("Counts towards best 10"):t("Outside best 10")}</summary>
      <p>{item.award.tier} · {locale==="zh-Hans"?`${item.award.placePoints} 名次积分 × ${item.award.fieldPercent}% 参赛规模系数。已核实赛果版本 ${item.revision}。`:`${item.award.placePoints} placement points × ${item.award.fieldPercent}% for field size. Verified result revision ${item.revision}.`}</p>
    </details>}
    <Link className="pp-link" href={"/events/"+item.eventSlug+"/results/"+item.divisionId}>{t("View verified result")}</Link>
  </li>)}</ul>;
}
export default function CompetitionRecord({record}:{record?:SportingRecord|null}){
  const {t,locale}=usePassportLocale();
  if(record===null)return <p>{t("Your competition record is temporarily unavailable. Your Passport is still available.")}</p>;
  if(!record?.records.length)return <p>{t("Verified results will appear here after an organiser publishes them.")}</p>;
  return <>
    <Cards records={record.records.slice(0,5)}/>
    {record.records.length>5&&<details><summary>{t("More results")}</summary><Cards records={record.records.slice(5)}/></details>}
    {record.seasons.length>0&&<div className="pp-record">
      <h4>{t("Provisional season points")}</h4>
      <p>{t("Preview only. Each season counts your best 10 results per discipline.")}</p>
      <ul className="pp-competition-results">{record.seasons.map(s=><li key={s.season+":"+s.discipline}>
        <strong>{s.season} · {t(disciplineLabel[s.discipline])}</strong>
        <p>{s.points} {t("provisional points")} · {locale==="zh-Hans"?`已计入 ${s.counted}/10 项成绩`:`${s.counted} of 10 results counted`}</p>
      </li>)}</ul>
    </div>}
  </>;
}
