"use client";
import {useCourtLocale} from "./court-locale";


import CourtStartMap from "./court-start-map";
import { GuidedStudioContext } from "./connected-workspace";
import PlayerLabel from "./player-label";
import {courtActivity,courtMatchStatus,type CourtMatchState} from "./court-activity";
import { useContext, useState, useSyncExternalStore, type ReactNode } from "react";

// View-only preferences, owned by the event workspace. No scheduling mutation.
export type CourtBoardNavigation={day:string;onDay:(day:string)=>void;court:string;onCourt:(court:string)=>void;presentation:"cards"|"timeline";onPresentation:(view:"cards"|"timeline")=>void};

export type TimelineItem={id:string;time:string;end?:string;court:string;courtId?:string;title:string;division?:string;note?:string;matchCode?:string;movable?:boolean;state:CourtMatchState;action?:ReactNode;open?:()=>void;delay?:()=>void};

const fixtureDragType="application/x-wpu-fixture";

function MatchLine({item,next=false,guided=false,drag=false}:{item:TimelineItem;next?:boolean;guided?:boolean;drag?:boolean}){
  const {t,locale}=useCourtLocale();
  const title=item.title.split(" vs ").map((name,i)=><span key={i}>{i>0&&(locale==="zh-Hans"?" 对 ":" vs ")}<PlayerLabel name={name}/></span>);
  const dragProps={draggable:!!drag&&item.movable===true,onDragStart:(e:React.DragEvent<HTMLElement>)=>{
    if(!drag||!item.movable)return;
    e.dataTransfer.setData(fixtureDragType,item.id);e.dataTransfer.effectAllowed="move";
  }};
  const status=courtMatchStatus(item);
  return <li className="es-timeline-match" data-state={item.state} data-match-status={status} data-time={item.time}>
    <div className="es-court-match-heading">
      <span className="wp-court-time"><time dateTime={item.time}>{item.time}</time>{item.end&&<span>–{item.end}</span>}</span>
      <span className="wp-court-booking-meta">{next&&<span className="wp-court-next">{t("Up next")}</span>}<span className="es-court-fixture-state wp-court-status" data-match-status={status}>{guided&&item.state==="In play"?t("In play · locked"):t(status)}</span></span>
    </div>
    {item.matchCode&&<span className="wp-court-code">{item.matchCode}</span>}
    {(item.division||item.note)&&<small className={item.note?"wp-court-note":undefined}>{[item.division,item.note].filter(Boolean).join(" · ")}</small>}
    {item.open?<button type="button" className="es-match-title" aria-label={t("Manage")+" "+item.title} onClick={item.open} {...dragProps}>{title}</button>:<strong {...dragProps}>{title}</strong>}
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

export default function CourtTimeline({items,advisory,label="Court timeline",dropCourts,onDropMatch,courtFilter,onCourtFilter,courtChoices}:{
  courtFilter?:string;onCourtFilter?:(court:string)=>void;courtChoices?:{id:string;name:string}[];items:TimelineItem[];advisory?:ReactNode;label?:string;dropCourts?:{id:string;name:string}[];onDropMatch?:(match:string,court:string)=>void;
}){
  const {t,locale}=useCourtLocale();
  const guided=useContext(GuidedStudioContext);
  const [ownCourt,setOwnCourt]=useState("");
  const court=courtFilter??ownCourt;
  const setCourt=onCourtFilter??setOwnCourt;
  const compact=useSyncExternalStore(subscribeToWidth,isCompact,serverWidth);
  const keyFor=(item:TimelineItem)=>item.courtId??item.court;
  const labels=new Map([...items.map(item=>[keyFor(item),item.court] as const),...(courtChoices??[]).map(court=>[court.id,court.name] as const),...(dropCourts??[]).map(court=>[court.id,court.name] as const)]);
  const courts=[...labels.keys()].sort((a,b)=>labels.get(a)!.localeCompare(labels.get(b)!,undefined,{numeric:true}));
  const explicit=courts.includes(court);
  const chosen=explicit?court:"";

  const byCourt=new Map<string,TimelineItem[]>();
  for(const item of items){
    const list=byCourt.get(keyFor(item));
    if(list)list.push(item);else byCourt.set(keyFor(item),[item]);
  }
  const visible=courts.filter(name=>!explicit||chosen===name);
  if(guided&&compact)visible.sort((a,b)=>Number((byCourt.get(b)??[]).some(m=>m.state==="In play"))-Number((byCourt.get(a)??[]).some(m=>m.state==="In play")));
  return <section className="es-day-timeline" aria-label={t(label)} data-guided-courts={guided||undefined}>
    {advisory}
    {!items.length&&<p>{t("No scheduled matches in this view.")}</p>}
    {guided&&!compact&&courts.length>1&&<CourtStartMap t={t} lanes={courts.map(id=>({id,name:labels.get(id)!,items:byCourt.get(id)??[]}))}
      onCourt={id=>setCourt(court===id?"":id)}/>}
    {courts.length>1&&<div className="es-court-timeline-toolbar">
      <label><span>{t("Court")}</span><select value={chosen} onChange={e=>setCourt(e.target.value)}>
        <option value="">{t("All courts")}</option>
        {courts.map(name=><option key={name} value={name}>{labels.get(name)}</option>)}
      </select></label>
    </div>}
    <div className="es-court-summary-grid">
      {visible.map(name=>{
        const ordered=(byCourt.get(name)??[]).sort((a,b)=>a.time.localeCompare(b.time));
        const activity=courtActivity(ordered);
        const inPlay=activity.playing;
        const [next,...later]=activity.upcoming;
        const awaiting=activity.awaiting;
        const finished=[...activity.finished].reverse();
        const status=activity.status;
        return <article className="es-court-summary-card" key={name} data-selected={explicit&&chosen===name} aria-label={labels.get(name)}>
          <header data-drop-court={dropCourts?.some(court=>court.id===name)?name:undefined}
            onDragOver={e=>{if(e.dataTransfer.types.includes(fixtureDragType)&&dropCourts?.some(court=>court.id===name)){e.preventDefault();e.dataTransfer.dropEffect="move";}}}
            onDrop={e=>{const id=e.dataTransfer.getData(fixtureDragType);if(!id||!dropCourts?.some(court=>court.id===name))return;e.preventDefault();onDropMatch?.(id,name);}}>
            <div className="wp-court-timeline-identity"><div className="es-court-identity"><h3>{labels.get(name)}</h3><span className="es-court-status wp-court-status" data-court-status={status}>{t(status)}</span></div><span className="wp-court-activity" data-court-activity>{locale==="zh-Hans"?[[activity.playing.length,"比赛中"],[activity.upcoming.length,"已安排"],[activity.awaiting.length,"待录入比分"],[activity.review.length,"待审核"],[activity.finished.length,"已结束"]].filter(([n])=>Number(n)>0).map(([n,label])=>n+" 场"+label).join(" · ")||t("No match bookings"):activity.summary||"No match bookings"}</span></div>{next?.delay&&<button className="es-secondary es-court-delay-trigger" type="button" onClick={next.delay}>{t("Running late?")}</button>}</header>
          {inPlay.length>0?<ul className="es-court-match-list">{inPlay.map(item=><MatchLine item={item} guided={guided} key={item.id}/>)}</ul>:guided&&next?null:<p className="es-court-empty-state">{t("No match in play")}</p>}
          {next?<ul className="es-court-match-list"><MatchLine item={next} guided={guided} next drag={!!onDropMatch}/></ul>:<p className="es-court-empty-state">{t("No more matches scheduled")}</p>}
          {later.length>0&&<details><summary>{locale==="zh-Hans"?`后续 ${later.length} 场比赛`:`${later.length} later ${later.length===1?"match":"matches"}`}</summary><ul className="es-court-match-list">
            {later.map(item=><MatchLine item={item} drag={!!onDropMatch} key={item.id}/>)}
          </ul></details>}
          {awaiting.length>0&&<ul className="es-court-match-list" aria-label={t("Waiting for scores")}>{awaiting.map(item=><MatchLine item={item} guided={guided} key={item.id}/>)}</ul>}
          {activity.reviewNotPlaying.length>0&&<ul className="es-court-match-list" aria-label={t("Scores awaiting verification")}>{activity.reviewNotPlaying.map(item=><MatchLine item={item} guided={guided} key={item.id}/>)}</ul>}
          {finished.length>0&&<details><summary>{locale==="zh-Hans"?`已结束 ${finished.length} 场`:`${finished.length} finished`}</summary><ul className="es-court-match-list">
            {finished.map(item=><MatchLine item={item} key={item.id}/>)}
          </ul></details>}
        </article>;
      })}
    </div>
  </section>;
}


