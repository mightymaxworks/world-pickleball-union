"use client";

import PlayerLabel from "./player-label";
import { useState, useSyncExternalStore, type ReactNode } from "react";

export type TimelineItem={id:string;time:string;court:string;title:string;state:"Upcoming"|"In play"|"Finished";action?:ReactNode;delay?:()=>void};

function MatchLine({item,next=false}:{item:TimelineItem;next?:boolean}){
  return <li className="es-timeline-match" data-state={item.state} data-time={item.time}>
    <div className="es-court-match-heading">
      <time dateTime={item.time}>{item.time}</time>
      <span className="es-court-fixture-state">{next?"Up next":item.state}</span>
    </div>
    <strong>{item.title.split(" vs ").map((name,i)=><span key={i}>{i>0&&" vs "}<PlayerLabel name={name}/></span>)}</strong>
    {item.action&&<div className="es-court-match-tools">{item.action}</div>}
  </li>;
}

const compactQuery="(max-width: 640px)";
function subscribeToWidth(listener:()=>void){
  const query=window.matchMedia(compactQuery);
  query.addEventListener("change",listener);
  return ()=>query.removeEventListener("change",listener);
}
const isCompact=()=>window.matchMedia(compactQuery).matches;
const serverWidth=()=>false;

export default function CourtTimeline({items}:{items:TimelineItem[]}){
  const [court,setCourt]=useState("");
  const compact=useSyncExternalStore(subscribeToWidth,isCompact,serverWidth);
  const courts=[...new Set(items.map(item=>item.court))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const explicit=courts.includes(court);
  const chosen=explicit?court:courts[0];
  if(!items.length)return <p>No scheduled matches in this view.</p>;
  const byCourt=new Map<string,TimelineItem[]>();
  for(const item of items){
    const list=byCourt.get(item.court);
    if(list)list.push(item);else byCourt.set(item.court,[item]);
  }
  return <section className="es-day-timeline" aria-label="Court timeline">
    {courts.length>1&&<div className="es-court-timeline-toolbar">
      <label><span>Court</span><select value={explicit||compact?chosen:""} onChange={e=>setCourt(e.target.value)}>
        {!compact&&<option value="">All courts</option>}
        {courts.map(name=><option key={name}>{name}</option>)}
      </select></label>
    </div>}
    <div className="es-court-summary-grid">
      {courts.filter(name=>!explicit||chosen===name).map(name=>{
        const ordered=byCourt.get(name)!.sort((a,b)=>a.time.localeCompare(b.time));
        const inPlay=ordered.filter(item=>item.state==="In play");
        const [next,...later]=ordered.filter(item=>item.state==="Upcoming");
        const finished=ordered.filter(item=>item.state==="Finished").reverse();
        return <article className="es-court-summary-card" key={name} data-selected={chosen===name} aria-label={name}>
          <header><h3>{name}</h3>{next?.delay&&<button className="es-secondary es-court-delay-trigger" type="button" onClick={next.delay}>Running late?</button>}</header>
          {inPlay.length>0?<ul className="es-court-match-list">{inPlay.map(item=><MatchLine item={item} key={item.id}/>)}</ul>:<p className="es-court-empty-state">No match in play</p>}
          {next?<ul className="es-court-match-list"><MatchLine item={next} next/></ul>:<p className="es-court-empty-state">No more matches scheduled</p>}
          {later.length>0&&<details><summary>{later.length} later {later.length===1?"match":"matches"}</summary><ul className="es-court-match-list">
            {later.map(item=><MatchLine item={item} key={item.id}/>)}
          </ul></details>}
          {finished.length>0&&<details><summary>{finished.length} finished</summary><ul className="es-court-match-list">
            {finished.map(item=><MatchLine item={item} key={item.id}/>)}
          </ul></details>}
        </article>;
      })}
    </div>
  </section>;
}
