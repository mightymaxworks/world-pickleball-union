"use client";

import PlayerLabel from "./player-label";
import { useState, type ReactNode } from "react";

export type TimelineItem={id:string;time:string;court:string;title:string;state:"Upcoming"|"In play"|"Finished";action?:ReactNode};

export default function CourtTimeline({items}:{items:TimelineItem[]}){
  const [court,setCourt]=useState("");
  const courts=[...new Set(items.map(item=>item.court))].sort();
  const chosen=courts.includes(court)?court:courts[0]??"";
  const times=[...new Set(items.map(item=>item.time))].sort();
  const bySlot=new Map<string,TimelineItem[]>();
  for(const item of items){
    const key=item.court+"\0"+item.time;
    bySlot.set(key,[...bySlot.get(key)??[],item]);
  }
  if(!items.length)return <p>No scheduled matches in this view.</p>;
  const live=items.filter(item=>item.state==="In play");
  const next=[...items].sort((a,b)=>a.time.localeCompare(b.time)).find(item=>item.state==="Upcoming");
  return <div className="es-day-timeline">
    <div className="es-timeline-now"><p><strong>Now</strong> {live.length?live.map(x=>x.court+" · "+x.title).join(" / "):"No matches in play"}</p>
      <p><strong>Next</strong> {next?next.time+" · "+next.court+" · "+next.title:"No upcoming matches"}</p></div>
    <label className="es-timeline-court">Court<select value={chosen} onChange={e=>setCourt(e.target.value)}>{courts.map(name=><option key={name}>{name}</option>)}</select></label>
    <div className="es-timeline-scroll" tabIndex={0} role="region" aria-label="Court timeline">
      <table><thead><tr><th scope="col">Time</th>{courts.map(name=><th key={name} scope="col" data-current={name===chosen}>{name}</th>)}</tr></thead>
        <tbody>{times.map(time=><tr key={time} data-current={bySlot.has(chosen+"\0"+time)}>
          <th scope="row">{time}</th>{courts.map(name=><td key={name} data-current={name===chosen}>{bySlot.get(name+"\0"+time)?.map(item=>
            <div key={item.id} className="es-timeline-match" data-state={item.state}>
              <strong>{item.title.split(" vs ").map((name,i)=><span key={i}>{i>0&&" vs "}<PlayerLabel name={name}/></span>)}</strong><small>{item.state}</small>{item.action}
            </div>)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
