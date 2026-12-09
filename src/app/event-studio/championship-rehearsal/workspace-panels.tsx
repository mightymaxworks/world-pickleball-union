"use client";

import {useState} from "react";
import {slotTime,type Championship,type Revision} from "@/lib/rehearsal/championship-drill";

export function CourtDelayReview({state}:{state:Championship}){
  const delay=state.delay!,lab=state.lab!;
  const rows=[delay.player.move,...delay.moves.filter(move=>move.id!==delay.player.move.id)];
  return <section className="champ-preview" aria-label="Court recovery preview">
    <p><strong>{delay.moves.length} slots would move.</strong> No changes applied yet. The in-play match keeps its original start and court.</p>
    <p>{delay.restCheck}</p>
    {delay.streamMove&&<p><strong>Livestream check:</strong> {delay.streamMove.label} moves from Court {delay.streamMove.before.court} to Court {delay.streamMove.after.court}. The practice stream stays on Court 1.</p>}
    <p><strong>Affected player:</strong> {delay.player.name} has a revised booking.</p>
    <ol className="champ-list">{rows.slice(0,3).map(move=><li key={move.id}>
      <strong>{move.label}</strong><div className="champ-moves"><span>Before <b>{slotTime(lab,move.before)}</b></span><span>After <b>{slotTime(lab,move.after)}</b></span></div>
    </li>)}</ol>
    {rows.length>3&&<details><summary>See all {rows.length} affected slots</summary><ol className="champ-list" start={4}>{rows.slice(3).map(move=><li key={move.id}>
      <strong>{move.label}</strong><div className="champ-moves"><span>Before <b>{slotTime(lab,move.before)}</b></span><span>After <b>{slotTime(lab,move.after)}</b></span></div>
    </li>)}</ol></details>}
  </section>;
}

export function Outputs({publication}:{publication:Revision}){
  const [view,setView]=useState<"results"|"passport"|"rankings">("results");
  const [player,setPlayer]=useState<string>();
  const names=[...publication.awards].sort((a,b)=>a.player.localeCompare(b.player));
  const record=names.find(row=>row.player===player)??names[0];
  const practiceNames=[...new Set(publication.records?.map(row=>row.player)??[])].sort((a,b)=>a.localeCompare(b));
  const practicePlayer=player&&practiceNames.includes(player)?player:practiceNames[0];
  return <section className="champ-card" aria-label="Published practice edition">
    <h2>Published practice edition {publication.number}</h2>
    <div role="group" aria-label="Choose result view" className="champ-pickers">
      <button type="button" className="es-secondary" aria-pressed={view==="results"} onClick={()=>setView("results")}>Results</button>
      <button type="button" className="es-secondary" aria-pressed={view==="passport"} onClick={()=>setView("passport")}>Practice Passport</button>
      {!publication.records&&<button type="button" className="es-secondary" aria-pressed={view==="rankings"} onClick={()=>setView("rankings")}>Practice rankings</button>}
    </div>
    {view==="results"&&<ul className="champ-list">{publication.winners.map(row=><li key={row.division}><strong>{row.division}</strong><span>{row.name}</span></li>)}</ul>}
    {view==="passport"&&publication.records&&practicePlayer&&<>
      <label htmlFor="match-day-player">Practice player</label>
      <select id="match-day-player" value={practicePlayer} onChange={e=>setPlayer(e.target.value)}>{practiceNames.map(name=><option key={name}>{name}</option>)}</select>
      <ul className="champ-list">{publication.records.filter(item=>item.player===practicePlayer).map(item=><li key={item.division}>
        <strong>{item.division}</strong><span>Place {item.place}</span>
      </li>)}</ul><p>Practice placements only. No ranking points are awarded.</p>
    </>}
    {view==="passport"&&record&&<>
      <label htmlFor="champ-passport-player">Mixed doubles player</label>
      <select id="champ-passport-player" value={record.player} onChange={e=>setPlayer(e.target.value)}>{names.map(row=><option key={row.player}>{row.player}</option>)}</select>
      <p><strong>{record.player}</strong> · Place {record.place} · {record.points} provisional practice points</p>
    </>}
    {view==="rankings"&&<><p>Practice points for mixed doubles only. One entry per player for the current edition.</p>
      <ol className="champ-list">{[...names].sort((a,b)=>b.points-a.points||a.player.localeCompare(b.player)).map(row=><li key={row.player}>
        <strong>{row.player}</strong><span>{row.points} points</span></li>)}</ol>
    </>}
  </section>;
}
