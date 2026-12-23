"use client";
import {localizedDivisionName,type EventDisplayCopy} from "@/lib/events/display-copy";
import {usePublicLocale} from "@/app/event-studio/public-locale";


import { useRef, useState } from "react";
import { matchSearchText } from "@/lib/tournaments/published-match-link";
import {publicCourtName} from "@/lib/waypoint/public-messages";
import {filterPublicMatches,type MatchFilterStatus} from "@/lib/public-events/spectator-centre";
import type { MatchDayRow } from "@/lib/tournaments/match-day";
import MatchDayTimes from "../../event-studio/match-day-times";

type PublishedRow=Omit<MatchDayRow,"previous"|"personalMatchCode">;

function CourtBoards({rows}:{rows:PublishedRow[]}){
  const {t,locale,count}=usePublicLocale();
  const byCourt=new Map<string,PublishedRow[]>();
  for(const row of rows){
    const entries=byCourt.get(row.court);
    if(entries)entries.push(row);else byCourt.set(row.court,[row]);
  }
  return <div className="wpu-public-courts">{[...byCourt].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([court,rows])=>{
    const active=rows.filter(r=>r.status==="playing"),upcoming=rows.filter(r=>r.status==="scheduled"),finished=rows.filter(r=>r.status==="complete");
    const state=active.length?"In play":upcoming.length?"Upcoming":"Finished";
    return <article className="wpu-public-court" key={court} aria-label={publicCourtName(locale,court)}>
      <header><h4>{publicCourtName(locale,court)}</h4><span className="wpu-public-court-status" data-status={state}>{t(state)}</span></header>
      {!!active.length&&<MatchDayTimes divisionLabelsReady locale={locale} rows={active}/>}
      {!!upcoming.length&&<><h5>{t("Up next")}</h5><MatchDayTimes divisionLabelsReady locale={locale} rows={upcoming.slice(0,1)}/>
        {upcoming.length>1&&<details><summary>{count(upcoming.length-1,"later")}</summary><MatchDayTimes divisionLabelsReady locale={locale} rows={upcoming.slice(1)}/></details>}</>}
      {!!finished.length&&<details open={!active.length&&!upcoming.length}><summary>{count(finished.length,"finished")}</summary><MatchDayTimes divisionLabelsReady locale={locale} rows={finished}/></details>}
    </article>;
  })}</div>;
}

export default function PublicMatchSchedule({rows,display,initialMatch,initialDivision,divisionNames={},copy}:{rows:PublishedRow[];display:boolean;initialMatch?:string;initialDivision?:string;divisionNames?:Record<string,string>;copy?:EventDisplayCopy}){
  const {t,locale,date,count}=usePublicLocale();
  const [query,setQuery]=useState(initialMatch??""),[day,setDay]=useState(""),[court,setCourt]=useState("");
  const [exact,setExact]=useState(!!initialMatch);
  const [division,setDivision]=useState(initialDivision??""),[status,setStatus]=useState<MatchFilterStatus>("all");
  const divisions=[...new Set(rows.map(r=>r.division))];
  const states=[["all","All matches"],["playing","Live matches"],["scheduled","Upcoming matches"],["complete","Completed matches"]] as const;
  const findInput=useRef<HTMLInputElement>(null);
  const days=[...new Set(rows.map(r=>r.date))];
  const courts=[...new Set(rows.map(r=>r.court))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const needle=matchSearchText(query);
  const filtered=Boolean(needle||day||court||division||status!=="all");
  const name=(raw:string)=>localizedDivisionName(raw,locale,copy,divisionNames[raw]);
  const contextual=filterPublicMatches(rows,{query,exact,day,court,division,status:"all"},name,raw=>publicCourtName(locale,raw));
  const matching=contextual.filter(row=>status==="all"||row.status===status).map(row=>({...row,division:name(row.division)}));
  const visibleDays=[...new Set(matching.map(r=>r.date))];
  return <>
    <div className="wpe-match-filters" role="group" aria-label={t("Match status")}>{states.map(([value,label])=><button type="button" key={value} className="wpe-button" aria-pressed={status===value} onClick={()=>setStatus(value)}>{t(label)} <span>{value==="all"?contextual.length:contextual.filter(r=>r.status===value).length}</span></button>)}</div>
    <div role="search" aria-label={t("Find scheduled matches")} className="wpu-match-search">
      <label className="wpu-match-search-query">{t("Find a match")}<input ref={findInput} type="search" value={query} onChange={e=>{setQuery(e.currentTarget.value);setExact(false);}} placeholder={t("Match code, division or court")}/>
      </label>
      {(divisions.length>1||division)&&<label>{t("Competition group")}<select value={division} onChange={e=>setDivision(e.currentTarget.value)}><option value="">{t("All competitions")}</option>
        {division&&!divisions.includes(division)&&<option value={division}>{name(division)}</option>}{divisions.map(raw=><option key={raw} value={raw}>{name(raw)}</option>)}</select></label>}
      {(days.length>1||day)&&<label>{t("Event day")}<select value={day} onChange={e=>setDay(e.currentTarget.value)}><option value="">{t("All days")}</option>
          {day&&!days.includes(day)&&<option value={day}>{date(day)}</option>}
          {days.map(day=><option key={day} value={day}>{date(day)}</option>)}</select>
      </label>}
      {(courts.length>1||court)&&<label>{t("Court")}<select value={court} onChange={e=>setCourt(e.currentTarget.value)}><option value="">{t("All courts")}</option>
          {court&&!courts.includes(court)&&<option value={court}>{publicCourtName(locale,court)}</option>}
          {courts.map(name=><option key={name} value={name}>{publicCourtName(locale,name)}</option>)}</select>
      </label>}
      {filtered&&<button type="button" className="wpe-button" onClick={()=>{setQuery("");setDay("");setCourt("");setDivision("");setStatus("all");setExact(false);findInput.current?.focus();}}>{t("Clear filters")}</button>}
    </div>
    {filtered&&<p className="wpu-match-search-count" role="status">{matching.length===0?t("No matches found. Try another match code, division or court."):count(matching.length,"matching")}</p>}
    {visibleDays.map(day=><section key={day}><h3>{date(day)}</h3>
      {display&&!filtered?<CourtBoards rows={matching.filter(r=>r.date===day)}/>:<MatchDayTimes divisionLabelsReady locale={locale} rows={matching.filter(r=>r.date===day)}/>}</section>)}
  </>;
}

