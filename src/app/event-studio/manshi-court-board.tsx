"use client";

import {useState} from "react";
import {displayDate} from "@/lib/events/model";
import {timeText} from "@/lib/scheduling/planner";
import type {eventScheduleBoard} from "@/lib/tournaments/service";
import WorkspacePanel from "./workspace-panel";

type Board=Awaited<ReturnType<typeof eventScheduleBoard>>;
type Match=Board["matches"][number];

export default function ManshiCourtBoard({title,venue,board,day,onDay,notice,onSuggest,onWholeEvent,onDropMatch,onVenue,onPractice,onCheckDraw,onPlace,onDelay,onOpenMatch,onEstimate}:{
  title:string;venue:string;board:Board;day:string;onDay:(day:string)=>void;notice:string;onSuggest:()=>void;onWholeEvent:()=>void;onDropMatch:(match:Match,court:string)=>void;
  onVenue?:()=>void;onPractice?:()=>void;onCheckDraw?:()=>void;onPlace:(match:Match)=>void;
  onDelay:(match:Match)=>void;onOpenMatch?:(match:Match)=>void;onEstimate:(match:Match)=>void;
}){
  const [live,setLive]=useState(false);
  const [chosenCourt,setChosenCourt]=useState("");
  const [details,setDetails]=useState<Match>();
  const [copiedCode,setCopiedCode]=useState("");
  const [dragging,setDragging]=useState<Match>();
  const courts=board.courts;
  const dayWindows=board.windows.filter(w=>w.date===day);
  const dateMatches=board.matches.filter(m=>m.day===day&&m.court&&m.time);
  const needsCourt=board.matches.filter(m=>(m.ready||m.reservation)&&m.movable&&(!m.time||!m.court));
  const canSchedule=dayWindows.length>0;
  const wholeEvent=board.days.length>1||new Set(board.matches.map(match=>match.division)).size>1;
  const canDelay=dateMatches.some(m=>m.movable);
  const inPlay=dateMatches.filter(m=>m.state==="In play").length;
  const selectedCourt=courts.some(c=>c.id===chosenCourt)?chosenCourt:(dayWindows[0]?.court??courts[0]?.id);
  const status=!canSchedule?"Set up court hours":!board.matches.length?"Lock the draw to schedule matches":
    live?(inPlay?inPlay+(inPlay===1?" match in play":" matches in play"):dateMatches.length?"Match day schedule":"No matches scheduled this day"):
    needsCourt.length?needsCourt.length+(needsCourt.length===1?" match needs a court":" matches need courts"):
    dateMatches.length?dateMatches.length+(dateMatches.length===1?" match scheduled":" matches scheduled"):"No matches scheduled this day";
  const planningHint=!canSchedule?"Add court opening hours for the selected day.":!board.matches.length?"Fixtures appear here after check-in and draw lock.":
    live?canDelay?"If play is running late, open the delay on the affected court.":"Tap a match to see its details.":
    needsCourt.length?"Review the proposed times across your courts.":"Choose Move on a booking, or drag it to another court.";
  return <section className="manshi-board" aria-label="All division courts">
    <header className="manshi-board-hero">
      <div><p>{title}</p><h1>Court board</h1><p>{venue?venue+" · ":""}Venue time</p></div>
      <div className="manshi-board-modes" role="group" aria-label="Court board mode">
        <button type="button" aria-pressed={!live} onClick={()=>setLive(false)}>Plan schedule</button>
        <button type="button" aria-pressed={live} onClick={()=>setLive(true)}>Match day</button>
      </div>
    </header>
    <div className="manshi-board-tools">
      <div><label htmlFor="manshi-board-date">Event day</label> <select id="manshi-board-date" value={day} onChange={e=>onDay(e.currentTarget.value)}>
        {board.days.map(date=><option key={date} value={date}>{displayDate(date)}</option>)}
      </select></div>
      {(onVenue||onPractice)&&<details><summary>More</summary><div>
        {onVenue&&<button type="button" onClick={onVenue}>Venue setup</button>}
        {!live&&canSchedule&&board.matches.length>0&&<button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");if(wholeEvent)onSuggest();else onWholeEvent();}}>{wholeEvent?"Suggest times for this day":"Review whole event"}</button>}
        {onPractice&&<button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");onPractice();}}>Rehearse across divisions</button>}
      </div></details>}
    </div>
    {notice&&<p className="manshi-board-feedback" role="status">{notice}</p>}
    <section className="manshi-board-next" aria-label="Next scheduling job">
      <div><h2>{status}</h2><p>{planningHint}</p></div>
      {!canSchedule&&onVenue?<button className="es-primary" type="button" onClick={onVenue}>Set up venue courts</button>:
        !board.matches.length&&onCheckDraw?<button className="es-primary" type="button" onClick={onCheckDraw}>Open check-in</button>:
        !live&&needsCourt.length>0&&<button className="es-primary" type="button" onClick={wholeEvent?onWholeEvent:onSuggest}>{wholeEvent?"Review whole event":"Review suggested schedule"}</button>}
    </section>
    <div className="manshi-board-section-head">
      <div><h2>Courts</h2><p>{day&&displayDate(day)}</p></div>
      <ul aria-label="Court board legend"><li data-state="available">Available</li><li data-state="scheduled">Scheduled</li>{live&&<li data-state="playing">In play</li>}</ul>
    </div>
    {courts.length>1&&<div className="manshi-board-court-picker" role="group" aria-label="Choose court">
      {courts.map(c=><button key={c.id} type="button" aria-pressed={c.id===selectedCourt} onClick={()=>setChosenCourt(c.id)}>{c.name}</button>)}
    </div>}
    <div className="manshi-board-lanes">{courts.map(c=>{
      const booked=dateMatches.filter(m=>m.courtId?m.courtId===c.id:m.court===c.name).sort((a,b)=>a.time!.localeCompare(b.time!));
      const window=dayWindows.find(w=>w.court===c.id);
      const reservations=board.reservations.filter(r=>r.court===c.id&&r.date===day);
      const next=booked.find(m=>m.movable);
      const playing=booked.find(m=>m.state==="In play");
      const room=board.slotMinutes;
      const openSlots=window&&!booked.length?Array.from({length:4},(_,index)=>window.start+room*index)
        .filter(t=>t+room<=window.end&&!reservations.some(r=>t<r.start+r.minutes&&t+room>r.start)):[];
      const slots=[...booked.map(m=>({key:m.id,time:m.time!,match:m,reserved:false})),
        ...reservations.map(r=>({key:"reserved:"+r.id,time:timeText(r.start),match:undefined,reserved:true})),
        ...openSlots.map(t=>({key:"available:"+t,time:timeText(t),match:undefined,reserved:false}))].sort((a,b)=>a.time.localeCompare(b.time));
      return <article key={c.id} aria-label={c.name} className="manshi-board-court" data-selected={c.id===selectedCourt}>
        <header data-drop-court={c.id}
          onDragOver={e=>{if(window&&dragging){e.preventDefault();e.dataTransfer.dropEffect="move";}}}
          onDrop={e=>{if(!window||!dragging)return;e.preventDefault();onDropMatch(dragging,c.id);setDragging(undefined);}}>
          <h3>{c.name}</h3><span>{window?dragging?"Drop to review a move":timeText(window.start)+"–"+timeText(window.end):"Closed"}</span>
        </header>
        <div className="manshi-board-slots">
          {live&&<div className="manshi-board-live">
            <p><strong>Now</strong> · {playing?.title??"Court free"}</p>
            <p><strong>Up next</strong> · {next?next.time+" · "+next.title:"No match waiting"}</p>
            {next&&<button className="es-secondary" type="button" onClick={()=>onDelay(next)}>Running late?</button>}
          </div>}
          {slots.map(({key,time,match,reserved})=><div className="manshi-board-slot" key={key}>
            <time>{time}</time>
            {match?<div className="manshi-board-booking"><button className="manshi-board-match" data-state={match.state==="In play"?"playing":"scheduled"} type="button" draggable={!live&&match.movable}
              onDragStart={e=>{if(!match.movable)return;e.dataTransfer.setData("text/plain",match.id);e.dataTransfer.effectAllowed="move";setDragging(match);}}
              onDragEnd={()=>setDragging(undefined)} onClick={()=>{setCopiedCode("");setDetails(match);}}>
              <strong>{match.title}</strong><span>{match.divisionName} · {match.state==="Upcoming"?match.stageLabel:match.state}{match.poolMatchup&&" · "+match.poolMatchup}</span>
            </button>
            {match.movable&&canSchedule?<button type="button" className="es-secondary" aria-label={"Move "+match.title} onClick={()=>onPlace(match)}>Move</button>:
              !match.movable&&<small>{match.lockReason??match.state}</small>}
            </div>:<span className="manshi-board-free">{reserved?"Reserved":"Available"}</span>}
          </div>)}
          {!slots.length&&<p>{window?"No free slots in these hours.":"No bookings for this day."}</p>}
        </div>
      </article>;
    })}</div>
    {!!needsCourt.length&&<details className="manshi-board-waiting">
      <summary>Matches without a court · {needsCourt.length}</summary><ul>{needsCourt.map(m=><li key={m.id}>
        <button type="button" onClick={()=>setDetails(m)}><strong>{m.title}</strong><span>{m.divisionName} · {m.stageLabel}</span></button>
      </li>)}</ul>
    </details>}
    {details&&<WorkspacePanel title="Match details" className="manshi-board-modal" onClose={()=>setDetails(undefined)}>
      <div className="es-fields"><div><h3>{details.title}</h3><p>{details.divisionName} · {details.stageLabel}{details.poolMatchup&&" · "+details.poolMatchup}</p></div>
        <p><strong>{details.time?details.court+" · "+details.time:"Needs a court"}</strong>{details.time&&" · "+displayDate(details.day)}<br/>{details.scoringLabel}</p>
        <p>Match code <strong>{details.matchCode}</strong></p>
        <button className="es-secondary" type="button" onClick={()=>void navigator.clipboard.writeText(details.matchCode).then(()=>setCopiedCode(details.id),()=>setCopiedCode("unavailable"))}>Copy match code</button>
        {copiedCode===details.id&&<p role="status">Match code copied.</p>}{copiedCode==="unavailable"&&<p role="status">Select and copy the match code above.</p>}
        {details.state!=="Upcoming"&&<p>{details.state}</p>}
        {details.deskNote&&<p>{details.deskNote}</p>}
        {details.stream&&<a href={details.stream.url} target="_blank" rel="noreferrer">Watch</a>}
        <div className="es-reg-actions manshi-board-modal-actions">
          {details.movable&&canSchedule&&<button type="button" className="es-primary" onClick={()=>{setDetails(undefined);onPlace(details);}}>{details.time?"Move match":"Find a court"}</button>}
          {onOpenMatch&&details.ready&&<button type="button" className={details.movable?"es-secondary":"es-primary"} onClick={()=>{setDetails(undefined);onOpenMatch(details);}}>Open match</button>}
          {live&&details.movable&&details.time&&<button type="button" className="es-secondary" onClick={()=>{setDetails(undefined);onDelay(details);}}>Delay from this match</button>}
          {details.state==="In play"&&!details.team&&<button type="button" className="es-secondary" onClick={()=>{setDetails(undefined);onEstimate(details);}}>Update finish estimate</button>}
        </div>
      </div>
    </WorkspacePanel>}
  </section>;
}
