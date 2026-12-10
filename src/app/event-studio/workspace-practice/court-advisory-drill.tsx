"use client";

import {useState} from "react";
import {courtAdvisoryPractice,practiceCases} from "@/lib/scheduling/court-advisory-practice";
import {recommendOpenCourt} from "@/lib/scheduling/court-recommendations";
import {CourtAdvisoryComparison} from "../court-advisory";
import WorkspacePanel from "../workspace-panel";

export default function CourtAdvisoryDrill(){
  const [scenario,setScenario]=useState<string>("rescue");
  const [open,setOpen]=useState(false);
  return <section className="es-connected-surface es-fill-court">
    <p className="es-kicker">Practice only</p><h2>Compare court recommendations</h2>
    <p>See how one decision can affect players and matches across the schedule.</p>
    <label>Scenario <select aria-label="Scenario" value={scenario} onChange={e=>setScenario(e.target.value)}>
      {practiceCases.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
    </select></label>
    <div><button type="button" className="es-primary" onClick={()=>setOpen(true)}>Compare options</button></div>
    {open&&<WorkspacePanel title="Compare court recommendations" onClose={()=>setOpen(false)}>
      <CourtAdvisoryComparison data={recommendOpenCourt(courtAdvisoryPractice(scenario),"c2")}/>
    </WorkspacePanel>}
  </section>;
}
