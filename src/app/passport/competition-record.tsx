import Link from "next/link";
import { disciplineLabel, type SportingRecord, type SportingResult, type Placement } from "@/lib/tournaments/sporting-record";

function ordinal(place:number){
  return place+(place%100>=11&&place%100<=13?"th":({1:"st",2:"nd",3:"rd"}[place%10]??"th"));
}
function finish({placement}: {placement:Placement}){
  if(placement.stage==="pools")return ordinal(placement.place)+" in "+placement.pool+" · Pool stage";
  if(placement.stage==="final")return placement.place===1?"Champion":"Runner-up";
  return (placement.stage==="knockout"?"Tied ":"")+ordinal(placement.place)+" place";
}
export function CompetitionResultSummary({event,division,date,partner,placement,incomplete}:{event:string;division:string;date?:string;partner?:string;placement?:Placement;incomplete?:string}){
  return <><strong>{event}</strong>
    <p>{division}{date&&<> · <time dateTime={date}>{new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(date))}</time></>}</p>
    <p><b>{placement?finish({placement}):incomplete}</b>{partner&&<> · With {partner}</>}</p></>;
}
function Cards({records}:{records:SportingResult[]}){
  return <ul className="pp-competition-results">{records.map(item=><li key={item.eventSlug+"/"+item.divisionId}>
    <CompetitionResultSummary {...item}/>
    {item.award&&<details><summary>{item.award.points} provisional points · {item.award.counted?"Counts towards best 10":"Outside best 10"}</summary>
      <p>{item.award.tier} · {item.award.placePoints} placement points × {item.award.fieldPercent}% for field size. Verified result revision {item.revision}.</p>
    </details>}
    <Link className="pp-link" href={"/events/"+item.eventSlug+"/results/"+item.divisionId}>View verified result</Link>
  </li>)}</ul>;
}
export default function CompetitionRecord({record}:{record?:SportingRecord|null}){
  if(record===null)return <p>Your competition record is temporarily unavailable. Your Passport is still available.</p>;
  if(!record?.records.length)return <p>Verified results will appear here after an organiser publishes them.</p>;
  return <>
    <Cards records={record.records.slice(0,5)}/>
    {record.records.length>5&&<details><summary>More results</summary><Cards records={record.records.slice(5)}/></details>}
    {record.seasons.length>0&&<div className="pp-record">
      <h4>Provisional season points</h4>
      <p>Preview only. Each season counts your best 10 results per discipline.</p>
      <ul className="pp-competition-results">{record.seasons.map(s=><li key={s.season+":"+s.discipline}>
        <strong>{s.season} · {disciplineLabel[s.discipline]}</strong>
        <p>{s.points} provisional points · {s.counted} of 10 results counted</p>
      </li>)}</ul>
    </div>}
  </>;
}
