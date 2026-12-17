"use client";

import CourtStartMap from "./court-start-map";
import { GuidedStudioContext } from "./connected-workspace";
import PlayerLabel from "./player-label";
import { useContext, useState, useSyncExternalStore, type ReactNode } from "react";

export type TimelineItem={id:string;time:string;end?:string;court:string;courtId?:string;title:string;division?:string;note?:string;movable?:boolean;state:"Upcoming"|"In play"|"Finished"|"Awaiting score";action?:ReactNode;delay?:()=>void};

function MatchLine({item,next=false,guided=false,drag}:{item:TimelineItem;next?:boolean;guided?:boolean;drag?:(item:TimelineItem|undefined)=>void}){
  return <li className="es-timeline-match" data-state={item.state} data-time={item.time}>
    <div className="es-court-match-heading">
      <time dateTime={item.time}>{item.time}</time>{item.end&&<span>–{item.end}</span>}
      <span className="es-court-fixture-state">{next?"Up next":guided&&item.state==="In play"?"In play · locked":item.state}</span>
    </div>
    {item.division&&<small>{item.division}{item.note?" · "+item.note:""}</small>}
    <strong draggable={!!drag&&item.movable===true} onDragStart={e=>{
      if(!drag||!item.movable)return;
      e.dataTransfer.setData("text/plain",item.id);e.dataTransfer.effectAllowed="move";drag(item);
    }} onDragEnd={()=>drag?.(undefined)}>{item.title.split(" vs ").map((name,i)=><span key={i}>{i>0&&" vs "}<PlayerLabel name={name}/></span>)}</strong>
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

export default function CourtTimeline({items,advisory,label="Court timeline",dropCourts,onDropMatch}:{
  items:TimelineItem[];advisory?:ReactNode;label?:string;dropCourts?:{id:string;name:string}[];onDropMatch?:(match:string,court:string)=>void;
}){
  const guided=useContext(GuidedStudioContext);
  const [court,setCourt]=useState("");
  const [dragging,setDragging]=useState<TimelineItem>();
  const compact=useSyncExternalStore(subscribeToWidth,isCompact,serverWidth);
  const keyFor=(item:TimelineItem)=>item.courtId??item.court;
  const labels=new Map([...items.map(item=>[keyFor(item),item.court] as const),...(dropCourts??[]).map(court=>[court.id,court.name] as const)]);
  const courts=[...labels.keys()].sort((a,b)=>labels.get(a)!.localeCompare(labels.get(b)!,undefined,{numeric:true}));
  const explicit=courts.includes(court);
  const chosen=explicit?court:courts[0];
  const oneCourtMobile=compact&&!guided;

  const byCourt=new Map<string,TimelineItem[]>();
  for(const item of items){
    const list=byCourt.get(keyFor(item));
    if(list)list.push(item);else byCourt.set(keyFor(item),[item]);
  }
  const visible=courts.filter(name=>!explicit||chosen===name);
  if(guided&&compact)visible.sort((a,b)=>Number((byCourt.get(b)??[]).some(m=>m.state==="In play"))-Number((byCourt.get(a)??[]).some(m=>m.state==="In play")));
  return <section className="es-day-timeline" aria-label={label} data-guided-courts={guided||undefined}>
    {advisory}
    {!items.length&&<p>No scheduled matches in this view.</p>}
    {guided&&!compact&&courts.length>1&&<CourtStartMap lanes={courts.map(id=>({id,name:labels.get(id)!,items:byCourt.get(id)??[]}))}
      onCourt={id=>setCourt(previous=>previous===id?"":id)}/>}
    {courts.length>1&&<div className="es-court-timeline-toolbar">
      <label><span>Court</span><select value={explicit||oneCourtMobile?chosen:""} onChange={e=>setCourt(e.target.value)}>
        {!oneCourtMobile&&<option value="">All courts</option>}
        {courts.map(name=><option key={name} value={name}>{labels.get(name)}</option>)}
      </select></label>
    </div>}
    <div className="es-court-summary-grid">
      {visible.map(name=>{
        const ordered=(byCourt.get(name)??[]).sort((a,b)=>a.time.localeCompare(b.time));
        const inPlay=ordered.filter(item=>item.state==="In play");
        const [next,...later]=ordered.filter(item=>item.state==="Upcoming");
        const awaiting=ordered.filter(item=>item.state==="Awaiting score");
        const finished=ordered.filter(item=>item.state==="Finished").reverse();
        return <article className="es-court-summary-card" key={name} data-selected={chosen===name} aria-label={labels.get(name)}>
          <header data-drop-court={dropCourts?.some(court=>court.id===name)?name:undefined}
            onDragOver={e=>{if(dragging&&dropCourts?.some(court=>court.id===name)){e.preventDefault();e.dataTransfer.dropEffect="move";}}}
            onDrop={e=>{if(!dragging||!dropCourts?.some(court=>court.id===name))return;e.preventDefault();onDropMatch?.(dragging.id,name);setDragging(undefined);}}>
            <h3>{labels.get(name)}</h3>{dragging&&dropCourts?.some(court=>court.id===name)&&<small>Drop to review a move</small>}{next?.delay&&<button className="es-secondary es-court-delay-trigger" type="button" onClick={next.delay}>Running late?</button>}</header>
          {inPlay.length>0?<ul className="es-court-match-list">{inPlay.map(item=><MatchLine item={item} guided={guided} key={item.id}/>)}</ul>:guided&&next?null:<p className="es-court-empty-state">No match in play</p>}
          {next?<ul className="es-court-match-list"><MatchLine item={next} guided={guided} next drag={onDropMatch?setDragging:undefined}/></ul>:<p className="es-court-empty-state">No more matches scheduled</p>}
          {later.length>0&&<details><summary>{later.length} later {later.length===1?"match":"matches"}</summary><ul className="es-court-match-list">
            {later.map(item=><MatchLine item={item} drag={onDropMatch?setDragging:undefined} key={item.id}/>)}
          </ul></details>}
          {awaiting.length>0&&<ul className="es-court-match-list" aria-label="Waiting for scores">{awaiting.map(item=><MatchLine item={item} guided={guided} key={item.id}/>)}</ul>}
          {finished.length>0&&<details><summary>{finished.length} finished</summary><ul className="es-court-match-list">
            {finished.map(item=><MatchLine item={item} key={item.id}/>)}
          </ul></details>}
        </article>;
      })}
    </div>
  </section>;
}
