"use client";

import {useState} from "react";
import {courtAdvisoryPractice,practiceCases} from "@/lib/scheduling/court-advisory-practice";
import {recommendOnTimeline} from "@/lib/scheduling/court-recommendations";
import {timeText} from "@/lib/scheduling/planner";
import {CourtRecommendation} from "../court-advisory";
import CourtTimeline from "../court-timeline";

export default function CourtAdvisoryDrill(){
  const [scenario,setScenario]=useState<string>("rescue");
  const board=courtAdvisoryPractice(scenario);
  const data=recommendOnTimeline(board,board.plan.courts.map(c=>c.id));
  return <section className="es-connected-surface es-fill-court">
    <p className="es-kicker">Practice only</p><h2>Court recommendations</h2>
    <label>Scenario <select aria-label="Scenario" value={scenario} onChange={e=>setScenario(e.target.value)}>
      {practiceCases.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
    </select></label>
    <CourtTimeline label="Recommendation timeline" advisory={data&&<CourtRecommendation key={scenario} data={data}/>} items={board.matches.flatMap(m=>{
      const court=board.plan.courts.find(c=>c.id===m.court);
      return !court||m.start===undefined?[]:[{id:m.id,time:timeText(m.start),court:court.name,courtId:court.id,title:m.title,division:m.divisionName,
        state:m.state==="playing"?"In play" as const:m.state==="finished"?"Finished" as const:"Upcoming" as const}];
    })}/>
  </section>;
}
