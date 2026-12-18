"use client";

import {useState} from "react";
import {displayDate} from "@/lib/events/model";
import {timeText} from "@/lib/scheduling/planner";
import type {eventScheduleBoard} from "@/lib/tournaments/service";
import WorkspacePanel from "./workspace-panel";
import PlayerLabel from "./player-label";

type Board=Awaited<ReturnType<typeof eventScheduleBoard>>;
type Match=Board["matches"][number];

export default function ManshiCourtBoard({board,day,onDay,beforePlay,initialPlan,courtFilter,onCourtFilter,onSuggest,onWholeEvent,onDropMatch,onVenue,onPractice,onCheckDraw,onPlace,onDelay,onOpenMatch,canOpenMatch,onEstimate,onOpenDivision}:{
  board:Board;day:string;onDay:(day:string)=>void;beforePlay:boolean;initialPlan:boolean;courtFilter:string;onCourtFilter:(court:string)=>void;onSuggest?:()=>void;onWholeEvent?:()=>void;onDropMatch?:(match:Match,court:string)=>void;
  onVenue?:()=>void;onPractice?:()=>void;onCheckDraw?:()=>void;onPlace:(match:Match)=>void;
  onDelay:(match:Match)=>void;onOpenMatch?:(match:Match)=>void;canOpenMatch:(match:Match)=>boolean;onEstimate:(match:Match)=>void;onOpenDivision:(match:Match)=>void;
}){
  const [mode,setMode]=useState<boolean>();
  const live=mode??!initialPlan;
  const [detailsId,setDetailsId]=useState<string>();
  const details=board.matches.find(m=>m.id===detailsId);
  const [copiedCode,setCopiedCode]=useState("");
  function openBooking(match:Match){
    if(!beforePlay&&onOpenMatch&&canOpenMatch(match)){onOpenMatch(match);return;}
    if(beforePlay&&!live&&match.movable&&canPlace){onPlace(match);return;}
    setCopiedCode("");setDetailsId(match.id);
  }
  const [dragging,setDragging]=useState<Match>();
  const courts=[...new Map([...board.courts.map(c=>[c.id,{id:c.id,name:c.name}] as const),
    ...board.matches.flatMap(m=>m.day===day&&m.court&&m.time?[[m.courtId??m.court,{id:m.courtId??m.court,name:m.court}] as const]:[])]).values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  const selectedCourt=courts.some(c=>c.id===courtFilter)?courtFilter:"";
  const visibleCourts=courts.filter(c=>!selectedCourt||c.id===selectedCourt);
  const dayWindows=board.windows.filter(w=>w.date===day);
  const dateMatches=board.matches.filter(m=>m.day===day&&m.court&&m.time);
  const needsCourt=board.matches.filter(m=>(m.ready||m.reservation)&&m.movable&&(!m.time||!m.court));
  const unassigned=board.matches.filter(m=>m.movable&&(!m.time||!m.court));
  const canSchedule=dayWindows.length>0;
  const wholeEvent=board.days.length>1||new Set(board.matches.map(match=>match.division)).size>1;
  const canDelay=dateMatches.some(m=>m.movable||m.team?.canDelay);
  const canPlace=board.windows.length>0;
  const firstReady=needsCourt.find(m=>m.ready);
  const inPlay=dateMatches.filter(m=>m.state==="In play").length;
  const status=!canSchedule&&!dateMatches.length?"Set up court hours":!board.matches.length?"Lock the draw to schedule matches":
    live?(inPlay?inPlay+(inPlay===1?" match in play":" matches in play"):needsCourt.length?needsCourt.length+(needsCourt.length===1?" match needs a court":" matches need courts"):dateMatches.length?dateMatches.length+(dateMatches.length===1?" match scheduled":" matches scheduled"):"No matches scheduled this day"):
    needsCourt.length?needsCourt.length+(needsCourt.length===1?" match needs a court":" matches need courts"):
    dateMatches.length?dateMatches.length+(dateMatches.length===1?" match scheduled":" matches scheduled"):"No matches scheduled this day";
  const planningHint=!canSchedule?dateMatches.length?"Existing bookings are shown. Add court hours before assigning new matches.":"Add court opening hours for the selected day.":!board.matches.length?"Fixtures appear here after check-in and draw lock.":
    live?canDelay?"If play is running late, open the delay on the affected court.":"Tap a match to manage its score and court.":
    needsCourt.length?onSuggest?"Review the proposed times across your courts.":"Select a ready match to assign a court.":onDropMatch?"Choose Move on a booking, or drag it to another court.":"Open a booking to manage it.";
  const actionable=!canSchedule||!board.matches.length||needsCourt.length>0||(!live&&beforePlay&&!!onWholeEvent&&canSchedule);
  return <section className="manshi-board" aria-label="Court cards">
    <div className="manshi-board-tools" role="group" aria-label="Court card filters">
      <div className="manshi-board-modes" role="group" aria-label="Court board mode">
        <button type="button" aria-pressed={!live} onClick={()=>setMode(false)}>Plan schedule</button>
        <button type="button" aria-pressed={live} onClick={()=>setMode(true)}>Match day</button>
      </div>
      <div className="manshi-board-filters">
      {board.days.length>0&&<div className="manshi-board-filter"><label htmlFor="manshi-board-date">Event day</label><select id="manshi-board-date" value={day} onChange={e=>onDay(e.currentTarget.value)}>
        {board.days.map(date=><option key={date} value={date}>{displayDate(date)}</option>)}
      </select></div>}
      {courts.length>1&&<label className="manshi-board-filter manshi-board-court-filter">Court <select aria-label="Court" value={selectedCourt} onChange={e=>onCourtFilter(e.currentTarget.value)}>
        <option value="">All courts</option>{courts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>}
      </div>
      <div className="manshi-board-tool-actions">
      {onPractice&&<button className="es-secondary" type="button" onClick={onPractice}>Rehearse across divisions</button>}
      {onVenue&&<details><summary>More</summary><div>
        {onVenue&&<button type="button" onClick={onVenue}>Venue setup</button>}
      </div></details>}
      </div>
    </div>
    <section className="manshi-board-next" data-actionable={actionable?"true":"false"} aria-label="Next scheduling job">
      <div><h2>{status}</h2><p>{planningHint}</p></div>
      <div className="es-reg-actions">
      {!canSchedule&&onVenue?<button className="es-primary" type="button" onClick={onVenue}>Set up venue courts</button>:
        !board.matches.length&&onCheckDraw?<button className="es-primary" type="button" onClick={onCheckDraw}>Open check-in</button>:
        !live&&canSchedule&&board.matches.length>0&&onWholeEvent&&beforePlay?<button className="es-primary" type="button" onClick={onWholeEvent}>Review whole event</button>:
        !live&&canSchedule&&needsCourt.length>0&&onSuggest?<button className="es-primary" type="button" onClick={wholeEvent&&onWholeEvent?onWholeEvent:onSuggest}>{wholeEvent&&onWholeEvent?"Review whole event":"Review suggested schedule"}</button>:
        firstReady&&canPlace&&(!onSuggest||live)&&<button className="es-primary" type="button" onClick={()=>onPlace(firstReady)}>Find a court</button>}
      {!live&&canSchedule&&firstReady&&onSuggest&&<button type="button" className="es-secondary" onClick={()=>onPlace(firstReady)}>Find a court</button>}
      {canPlace&&needsCourt.length>1&&onSuggest&&<button type="button" className="es-secondary" onClick={onSuggest}>Suggest a schedule</button>}
      </div>
    </section>
    <div className="manshi-board-section-head">
      <ul aria-label="Court board legend"><li data-state="available">Open court time</li><li data-state="scheduled">Scheduled</li>{live&&<li data-state="playing">In play</li>}</ul>
    </div>
    <div className="manshi-board-lanes">{visibleCourts.map(c=>{
      const booked=dateMatches.filter(m=>(m.courtId??m.court)===c.id).sort((a,b)=>a.time!.localeCompare(b.time!));
      const window=dayWindows.find(w=>w.court===c.id);
      const reservations=board.reservations.filter(r=>r.court===c.id&&r.date===day);
      const next=booked.find(m=>m.state==="Upcoming");
      const playing=booked.find(m=>m.state==="In play");
      const room=board.slotMinutes;
      const openSlots=window&&!booked.length?Array.from({length:4},(_,index)=>window.start+room*index)
        .filter(t=>t+room<=window.end&&!reservations.some(r=>t<r.start+r.minutes&&t+room>r.start)):[];
      const slots=[...booked.map(m=>({key:m.id,time:m.time!,match:m,reserved:false})),
        ...reservations.map(r=>({key:"reserved:"+r.id,time:timeText(r.start),match:undefined,reserved:true})),
        ...openSlots.map(t=>({key:"available:"+t,time:timeText(t),match:undefined,reserved:false}))].sort((a,b)=>a.time.localeCompare(b.time));
      return <article key={c.id} aria-label={c.name} className="manshi-board-court">
        <header data-drop-court={window&&onDropMatch?c.id:undefined}
          onDragOver={e=>{if(window&&dragging&&onDropMatch){e.preventDefault();e.dataTransfer.dropEffect="move";}}}
          onDrop={e=>{if(!window||!dragging||!onDropMatch)return;e.preventDefault();onDropMatch(dragging,c.id);setDragging(undefined);}}>
          <h3>{c.name}</h3><span>{window?dragging?"Drop to review a move":timeText(window.start)+"–"+timeText(window.end):"Hours not set"}</span>
        </header>
        <div className="manshi-board-slots">
          {live&&<div className="manshi-board-live">
            <p><strong>Now</strong> · {playing?.title??"No match in play"}</p>
            <p><strong>Up next</strong> · {next?next.time+" · "+next.title:"No match waiting"}</p>
            {next&&(next.movable||next.team?.canDelay)&&<button className="es-secondary" type="button" onClick={()=>onDelay(next)}>Running late?</button>}
          </div>}
          {slots.map(({key,time,match,reserved})=><div className="manshi-board-slot" data-time={time} key={key}>
            <time>{time}</time>
            {match?<div className="manshi-board-booking"><button className="manshi-board-match" data-match-state={match.state} data-state={match.state==="In play"?"playing":"scheduled"} type="button" draggable={!!onDropMatch&&!live&&match.movable}
              onDragStart={e=>{if(!match.movable||!onDropMatch)return;e.dataTransfer.setData("text/plain",match.id);e.dataTransfer.effectAllowed="move";setDragging(match);}}
              onDragEnd={()=>setDragging(undefined)} onClick={()=>openBooking(match)}>
              <strong>{match.title.split(" vs ").map((name,i)=><span key={i}>{i>0&&" vs "}<PlayerLabel name={name}/></span>)}</strong><span>{match.divisionName}</span><span>{match.state==="Upcoming"?match.stageLabel:match.state}{match.poolMatchup&&" · "+match.poolMatchup}</span>
            </button>
            {match.movable&&canPlace?<button type="button" className="es-secondary" aria-label={"Move "+match.title} onClick={()=>onPlace(match)}>Move</button>:
              !match.movable&&<small>{match.lockReason??match.state}</small>}
            {live&&onOpenMatch&&canOpenMatch(match)&&<button className="es-secondary" type="button" onClick={()=>onOpenMatch(match)}>{match.deskNote==="Score awaiting verification"?"Verify score":match.team&&match.state==="Finished"?"Review match":"Open match"}</button>}
            </div>:<span className="manshi-board-free">{reserved?"Reserved":"Open court time"}</span>}
          </div>)}
          {!slots.length&&<p>{window?"No bookings shown in these hours.":"No bookings for this day."}</p>}
        </div>
      </article>;
    })}</div>
    {!!unassigned.length&&<details className="manshi-board-waiting">
      <summary>Matches without a court · {unassigned.length}</summary><ul>{unassigned.map(m=><li key={m.id}>
        <button type="button" onClick={()=>openBooking(m)}><strong>{m.title}</strong><span>{m.divisionName} · {m.stageLabel}</span></button>
      </li>)}</ul>
    </details>}
    {details&&<WorkspacePanel title="Match details" className="manshi-board-modal" onClose={()=>setDetailsId(undefined)}>
      <div className="es-fields"><div><h3>{details.title}</h3><p>{details.divisionName} · {details.stageLabel}{details.poolMatchup&&" · "+details.poolMatchup}</p></div>
        <p><strong>{details.time?details.court+" · "+details.time:"Needs a court"}</strong>{details.time&&" · "+displayDate(details.day)}<br/>{details.scoringLabel}</p>
        <p>Match code <strong>{details.matchCode}</strong></p>
        <button className="es-secondary" type="button" onClick={()=>void navigator.clipboard.writeText(details.matchCode).then(()=>setCopiedCode(details.id),()=>setCopiedCode("unavailable"))}>Copy match code</button>
        {copiedCode===details.id&&<p role="status">Match code copied.</p>}{copiedCode==="unavailable"&&<p role="status">Select and copy the match code above.</p>}
        {details.state!=="Upcoming"&&<p>{details.state}</p>}
        {details.deskNote&&<p>{details.deskNote}</p>}
        {details.stream&&<a href={details.stream.url} target="_blank" rel="noreferrer">Watch</a>}
        <div className="es-reg-actions manshi-board-modal-actions">
          {details.movable&&canPlace&&<button type="button" className="es-primary" onClick={()=>{setDetailsId(undefined);onPlace(details);}}>{details.time?"Move match":"Find a court"}</button>}
          {onOpenMatch&&canOpenMatch(details)&&<button type="button" className={details.movable?"es-secondary":"es-primary"} onClick={()=>{setDetailsId(undefined);onOpenMatch(details);}}>{details.deskNote==="Score awaiting verification"?"Verify score":details.team&&details.state==="Finished"?"Review match":"Open match"}</button>}
          {(details.movable||details.team?.canDelay)&&details.time&&<button type="button" className="es-secondary" onClick={()=>{setDetailsId(undefined);onDelay(details);}}>{details.team?"Delay team match":"Delay from this match"}</button>}
          {details.state==="In play"&&!details.team&&<button type="button" className="es-secondary" onClick={()=>{setDetailsId(undefined);onEstimate(details);}}>Update finish estimate</button>}
          <button type="button" className="es-secondary" onClick={()=>{setDetailsId(undefined);onOpenDivision(details);}}>Open division</button>
        </div>
      </div>
    </WorkspacePanel>}
  </section>;
}

