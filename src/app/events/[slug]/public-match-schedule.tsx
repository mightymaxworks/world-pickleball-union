"use client";

import { useRef, useState } from "react";
import { displayDate } from "@/lib/events/model";
import { matchSearchText } from "@/lib/tournaments/published-match-link";
import type { MatchDayRow } from "@/lib/tournaments/match-day";
import MatchDayTimes from "../../event-studio/match-day-times";

type PublishedRow=Omit<MatchDayRow,"previous"|"personalMatchCode">;

function CourtBoards({rows}:{rows:PublishedRow[]}){
  const byCourt=new Map<string,PublishedRow[]>();
  for(const row of rows){
    const entries=byCourt.get(row.court);
    if(entries)entries.push(row);else byCourt.set(row.court,[row]);
  }
  return <div className="wpu-public-courts">{[...byCourt].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([court,rows])=>{
    const active=rows.filter(r=>r.status==="playing"),upcoming=rows.filter(r=>r.status==="scheduled"),finished=rows.filter(r=>r.status==="complete");
    const state=active.length?"In play":upcoming.length?"Upcoming":"Finished";
    return <article className="wpu-public-court" key={court} aria-label={court}>
      <header><h4>{court}</h4><span className="wpu-public-court-status" data-status={state}>{state}</span></header>
      {!!active.length&&<MatchDayTimes rows={active}/>}
      {!!upcoming.length&&<><h5>Up next</h5><MatchDayTimes rows={upcoming.slice(0,1)}/>
        {upcoming.length>1&&<details><summary>{upcoming.length-1} later {upcoming.length===2?"match":"matches"}</summary><MatchDayTimes rows={upcoming.slice(1)}/></details>}</>}
      {!!finished.length&&<details open={!active.length&&!upcoming.length}><summary>{finished.length} finished {finished.length===1?"match":"matches"}</summary><MatchDayTimes rows={finished}/></details>}
    </article>;
  })}</div>;
}

export default function PublicMatchSchedule({rows,display,initialMatch}:{rows:PublishedRow[];display:boolean;initialMatch?:string}){
  const [query,setQuery]=useState(initialMatch??""),[day,setDay]=useState(""),[court,setCourt]=useState("");
  const [exact,setExact]=useState(!!initialMatch);
  const findInput=useRef<HTMLInputElement>(null);
  const days=[...new Set(rows.map(r=>r.date))];
  const courts=[...new Set(rows.map(r=>r.court))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const needle=matchSearchText(query);
  const filtered=Boolean(needle||day||court);
  const matching=rows.filter(row=>(!day||row.date===day)&&(!court||row.court===court)&&
    (!needle||(exact?!!row.matchCode&&matchSearchText(row.matchCode)===needle:
      [row.matchCode,row.division,row.court,row.publicLabel,row.detail].some(value=>value&&matchSearchText(value).includes(needle)))));
  const visibleDays=[...new Set(matching.map(r=>r.date))];
  return <>
    <div role="search" aria-label="Find scheduled matches" className="wpu-match-search">
      <label className="wpu-match-search-query">Find a match
        <input ref={findInput} type="search" value={query} onChange={e=>{setQuery(e.currentTarget.value);setExact(false);}} placeholder="Match code, division or court"/>
      </label>
      {(days.length>1||day)&&<label>Event day
        <select value={day} onChange={e=>setDay(e.currentTarget.value)}><option value="">All days</option>
          {day&&!days.includes(day)&&<option value={day}>{displayDate(day)}</option>}
          {days.map(date=><option key={date} value={date}>{displayDate(date)}</option>)}</select>
      </label>}
      {(courts.length>1||court)&&<label>Court
        <select value={court} onChange={e=>setCourt(e.currentTarget.value)}><option value="">All courts</option>
          {court&&!courts.includes(court)&&<option value={court}>{court}</option>}
          {courts.map(name=><option key={name} value={name}>{name}</option>)}</select>
      </label>}
      {filtered&&<button type="button" className="wpe-button" onClick={()=>{setQuery("");setDay("");setCourt("");setExact(false);findInput.current?.focus();}}>Clear filters</button>}
    </div>
    {filtered&&<p className="wpu-match-search-count" role="status">{matching.length===0?"No matches found. Try another match code, division or court.":matching.length+" matching "+(matching.length===1?"match":"matches")}</p>}
    {visibleDays.map(date=><section key={date}><h3>{displayDate(date)}</h3>
      {display&&!filtered?<CourtBoards rows={matching.filter(r=>r.date===date)}/>:<MatchDayTimes rows={matching.filter(r=>r.date===date)}/>}</section>)}
  </>;
}
