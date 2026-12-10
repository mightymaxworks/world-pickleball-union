"use client";

import {useState,useSyncExternalStore} from "react";
import {sample} from "@/lib/rehearsal/fixture";
import type {PracticeView} from "@/lib/events/workspace";
import {GuidedStudioContext} from "../connected-workspace";
import CourtDelayDrill from "../court-delay-rehearsal/drill";
import CourtAdvisoryDrill from "./court-advisory-drill";
import OpenCourtDrill from "./open-court-drill";
import RehearsalWorkspace from "../rehearsal";

const fixture=sample("small");
const noChange=()=>{};
const hydrationSubscribe=()=>noChange;
const inBrowser=()=>true, onServer=()=>false;

export default function WorkspacePractice(){
  const hydrated=useSyncExternalStore(hydrationSubscribe,inBrowser,onServer);
  const [exercise,setExercise]=useState<"pools"|"courts">("pools");
  const [view,setView]=useState<PracticeView>("groups");
  const [day,setDay]=useState(0);
  const [allCourts,setAllCourts]=useState(true);
  const [practice,setPractice]=useState(0);
  return <GuidedStudioContext.Provider value={true}>
    <section className="es-connected es-workspace-practice" data-guided="true" data-mode="rehearse">
      <div className="es-connected-surface es-court-drill-intro">
        <p className="es-kicker">WPU Event Studio · Practice only</p>
        <h1>Practise All Pools and Courts</h1>
        <p>This workspace uses sample players. It cannot change any real event.</p>
        <div className="rh-actions" role="group" aria-label="Practice exercise">
          <button type="button" className="es-secondary" disabled={!hydrated} aria-pressed={exercise==="pools"} onClick={()=>{setExercise("pools");setView("groups");}}>All Pools</button>
          <button type="button" className="es-secondary" disabled={!hydrated} aria-pressed={exercise==="courts"} onClick={()=>setExercise("courts")}>Courts</button>
        </div>
      </div>
      <div hidden={exercise!=="pools"}>
        <RehearsalWorkspace key={practice} initialPreview={{fixture,useDivisionTiming:false}} savingEvent={false}
          onSaveEvent={noChange} onOpenSchedule={noChange} onClose={noChange}
          connected={{onManagePlayers:noChange,visible:exercise==="pools",view,changeView:setView,division:"senior",onDivision:noChange,day,onDay:setDay,
            allCourts,onAllCourts:setAllCourts,preparing:false,newton:false,onNewton:noChange,onProgress:noChange,onCourtImpact:noChange,
            onKeepPlan:noChange,canKeepPlan:false,onProposal:noChange,onReviewLive:noChange}}/>
        <button type="button" className="es-secondary" onClick={()=>{setView("groups");setPractice(p=>p+1);}}>Reset pool practice</button>
      </div>
      <div hidden={exercise!=="courts"}><CourtAdvisoryDrill/><OpenCourtDrill/><CourtDelayDrill/></div>
    </section>
  </GuidedStudioContext.Provider>;
}
