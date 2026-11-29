"use client";

import { useMemo, useState } from "react";
import type { Result } from "@/lib/rehearsal/draw";
import { playerLabel } from "@/lib/rehearsal/fixture";
import { playerCapacity } from "@/lib/rehearsal/player-capacity";
import { projection, type Rehearsal } from "@/lib/rehearsal/session";

const pageSize=12;
const number=(n:number)=>n.toLocaleString("en-GB");
function duration(min:number){return min<60?min+" min":number(Math.floor(min/60))+" hr"+(min%60?" "+min%60+" min":"");}
export default function PlayerCapacityPanel({lab,played}:{lab:Rehearsal;played:Map<string,Result>}){
  const stats=useMemo(()=>playerCapacity(lab.fixture,lab.draw,lab.schedule,lab.settings,played,projection(lab)),[lab,played]);
  const names=useMemo(()=>new Map(lab.draw.divisions.map(d=>[d.id,d.name])),[lab.draw.divisions]);
  const [query,setQuery]=useState("");
  const [view,setView]=useState("multi");
  const [page,setPage]=useState(0);
  const term=query.trim().toLowerCase();
  const visible=stats.players.filter(p=>term?(/^\d+$/.test(term)?p.id===Number(term):playerLabel(lab.fixture,p.id).toLowerCase().includes(term)):
    view==="all"||view==="multi"&&p.events.length>1||view==="issues"&&p.room.length<p.events.length);
  visible.sort((a,b)=>(b.events.length-b.fits.length)-(a.events.length-a.fits.length)
    ||(b.events.length-b.room.length)-(a.events.length-a.room.length)||b.events.length-a.events.length||a.id-b.id);
  const at=Math.min(page,Math.max(0,Math.ceil(visible.length/pageSize)-1));
  const list=visible.slice(at*pageSize,(at+1)*pageSize);
  const labels=(ids:string[])=>ids.map(id=>names.get(id)??id).join(", ")||"None of their current entries";
  return <section className="rh-capacity" aria-labelledby="rh-capacity-title">
    <h3 id="rh-capacity-title">How many events can each player fit?</h3>
    <p>Counts update with this plan. We check court hours, reservations and the configured rest between matches across all divisions.</p>
    <div className="rh-capacity-summary">
      <div><strong>{number(stats.fitsAll)} of {number(stats.players.length)}</strong><span>can fit every event they entered in this run</span></div>
      <div><strong>{number(stats.needsAttention)}</strong><span>have a clash, a missing slot or a risk if they advance</span></div>
      <div><strong>{duration(stats.openMinutes)}</strong><span>of usable court time after closures and reservations</span></div>
    </div>
    <p className="rh-note">{lab.settings.courtCount} courts in use · {duration(stats.matchMinutes)} allocated to match slots. An hour on two courts counts as two court-hours.</p>
    <div className="rh-inputs">
      <label>Find a player<input type="search" value={query} placeholder="Name or player number" onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
      <label>Show players<select value={view} onChange={e=>{setView(e.target.value);setPage(0);}}>
        <option value="multi">In several events</option><option value="issues">Need attention</option><option value="all">Everyone</option>
      </select></label>
    </div>
    {!list.length?<p>No matching players. Try another name or choose Everyone.</p>:
      <ul className="rh-capacity-players">{list.map(p=><li key={p.id}>
        <details><summary><span>{playerLabel(lab.fixture,p.id)}</span><strong>{p.fits.length} of {p.events.length} fit this run</strong></summary>
          <p><strong>{p.exact?"One combination that fits":"One checked combination"}.</strong> {labels(p.fits)}.</p>
          {p.room.length<p.fits.length&&<p><strong>{p.room.length} with room for the later rounds checked.</strong> {labels(p.room)}. If this player advances, the larger combination could clash or need another court slot.</p>}
          {!p.exact&&<p>There may be a larger combination. These are the entries the check could fit.</p>}
          <ul className="rh-capacity-events">
            {p.events.map(e=><li key={e.division}><strong>{names.get(e.division)}</strong>
              <span>{e.missing?e.missing+(e.missing===1?" match needs":" matches need")+" a court time":
                e.blocked?"Matches in this event overlap or need more rest":
                e.reserve?"Team reserve, no time needed unless selected":
                e.matches?e.matches+(e.matches===1?" match":" matches")+" · "+duration(e.minutes)+" of play in this run":"No matches needed in this run"}
                {e.possibleMissing>0?" · A later path can still need a court time":""}</span></li>)}
          </ul>
          {p.issues.length>0&&<ul className="rh-capacity-reasons">{p.issues.map(i=><li key={i.a+"|"+i.b}>{names.get(i.a)} and {names.get(i.b)} {i.type==="possible"?(i.overlap?"could overlap if this player advances":"could leave too little rest if this player advances"):
            (i.overlap?"overlap in this run":"do not leave enough rest in this run")}.</li>)}</ul>}
        </details>
      </li>)}</ul>}
    {visible.length>pageSize&&<div className="rh-toolbar"><button className="es-secondary" type="button" disabled={at===0} onClick={()=>setPage(at-1)}>Previous players</button>
      <span>{number(at*pageSize+1)}–{number(Math.min((at+1)*pageSize,visible.length))} of {number(visible.length)}</span>
      <button className="es-secondary" type="button" disabled={(at+1)*pageSize>=visible.length} onClick={()=>setPage(at+1)}>Next players</button></div>}
    <p className="rh-note">These counts are for the entries and times in this rehearsal. They are not registration limits. Different results or a new schedule can change what fits.</p>
  </section>;
}
