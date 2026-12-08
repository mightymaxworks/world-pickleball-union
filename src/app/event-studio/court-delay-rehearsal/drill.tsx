"use client";

import {useState} from "react";
import {assignCourts,lockLineups,manshiRules,newFixture,startMatch,submitLineup,suggestLineup} from "@/lib/team-events/fixture";
import {TeamFixtureWorkspace} from "../team-rehearsal";

function sample(){
  const fixture=newFixture({...manshiRules(),courtCount:1});
  const a=submitLineup(fixture,"a",suggestLineup(fixture,"a")!)!;
  const b=submitLineup(a,"b",suggestLineup(a,"b")!)!;
  const locked=lockLineups(b)!;
  const scheduled={...locked,courts:assignCourts(locked).courts};
  const first=Object.values(scheduled.courts).sort((a,b)=>a.start-b.start)[0];
  return startMatch(scheduled,first.game)!;
}

export default function CourtDelayDrill(){
  const [state,setState]=useState(sample);
  const [session,setSession]=useState(0);
  return <>
    <section className="es-connected-surface es-court-drill-intro" aria-label="Practice instructions">
      <p className="es-kicker">Event Studio · Practice only</p>
      <h1>Rehearse a court delay</h1>
      <p>Court 1 is running late. See what would move without changing a real tournament.</p>
    </section>
    <TeamFixtureWorkspace key={session} state={state} onChange={setState} view="courts" onView={()=>{}} onExit={()=>{}} practiceOnly/>
      <button type="button" className="es-secondary" onClick={()=>{setState(sample());setSession(n=>n+1);}}>Reset practice</button>
  </>;
}
