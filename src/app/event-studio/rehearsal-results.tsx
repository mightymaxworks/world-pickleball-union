"use client";

import { useContext, useMemo, useState } from "react";
import { CompetitionResultSummary } from "../passport/competition-record";
import { type Division, type Draw, type Result } from "@/lib/rehearsal/draw";
import { playerLabel, type Fixture } from "@/lib/rehearsal/fixture";
import { rehearsalPlacements } from "@/lib/rehearsal/sporting-preview";
import { GuidedStudioContext } from "./connected-workspace";
import RehearsalHeading from "./rehearsal-heading";
import WorkspacePanel from "./workspace-panel";

export default function RehearsalResults({fixture,draw,division,played,showDraw}:{fixture:Fixture;draw:Draw;division:Division;
  played:Map<string,Result>;showDraw:()=>void}){
  const guided=useContext(GuidedStudioContext);
  const [open,setOpen]=useState(false);
  const [selection,setSelection]=useState("");
  const {placements,complete,scored}=useMemo(()=>rehearsalPlacements(draw,division,played),[draw,division,played]);
  const entries=division.unit==="doubles"||division.unit==="singles"?division.entries:[];
  const players=entries.flatMap(entry=>entry.players.map(id=>({key:entry.id+":"+id,id,entry,name:playerLabel(fixture,id)})))
    .sort((a,b)=>a.name.localeCompare(b.name)||a.entry.seed-b.entry.seed);
  const nameCount=new Map<string,number>();
  for(const player of players)nameCount.set(player.name,(nameCount.get(player.name)??0)+1);
  const selected=players.find(player=>player.key===selection)??players[0];
  const partner=selected?.entry.players.find(id=>id!==selected.id);
  const placement=selected&&placements.get(selected.entry.id);
  return <section className="es-rehearsal es-play-board" aria-label="Rehearsal results">
    <RehearsalHeading title="Results" summary={division.name+" · "+(complete?"Simulation complete":scored+" matches scored")}>
      {players.length>0&&<button type="button" className={guided?"es-secondary":"es-primary"} onClick={()=>setOpen(true)}>Preview player record</button>}
      <button type="button" className="es-secondary" onClick={showDraw}>View draw</button>
    </RehearsalHeading>
    {!players.length&&<p>{division.unit==="teams"?"Player record preview is available for singles and doubles.":"There are no players in this rehearsal division yet."}</p>}
    {open&&selected&&<WorkspacePanel title="Preview player record" onClose={()=>setOpen(false)}>
      <div className="rh-inputs es-preview-record">
        <p><strong>Simulation only</strong> · Nothing is saved to Passport or published.</p>
        <label>Player<select value={selected.key} onChange={e=>setSelection(e.target.value)}>
          {players.map(player=><option key={player.key} value={player.key}>{player.name}{(nameCount.get(player.name)??0)>1?" · Entry "+player.entry.seed:""}</option>)}
        </select></label>
        <section className="es-connected-surface" aria-label="Sporting record preview" aria-live="polite">
          <h3>Sporting record</h3>
          <CompetitionResultSummary event={fixture.name} division={division.name} date={fixture.days[0]}
            partner={partner===undefined?undefined:playerLabel(fixture,partner)} placement={placement}
            incomplete={complete?"No simulated placement":"Finish pending"}/>
        </section>
      </div>
    </WorkspacePanel>}
  </section>;
}
