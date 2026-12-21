"use client";

import { useMemo, useState } from "react";
import { checkCourtBatch, checkCourtEdit, courtMatchLocked, MAX_COURT_BATCH, rehearsalCourtBatch, resolveCourt, type CourtChange, type CourtEdit, type CourtRehearsalProposal, type CourtRehearsalSnapshot } from "@/lib/tournaments/court-board";
import { outcomeText, type Match, type RunState } from "@/lib/tournaments/round-robin";
import { displayDate } from "@/lib/events/model";
import { poolName } from "@/lib/tournaments/live-pools";
import CourtTimeline, {type CourtBoardNavigation} from "./court-timeline";
import CourtDelayPanel from "./court-delay-panel";
import {delayEdit,delayReview} from "./court-delay-run";
import MatchCourtEditor from "./match-court-editor";
import RehearsalHeading from "./rehearsal-heading";
import WorkspacePanel from "./workspace-panel";

const label=(state:RunState,m:Pick<Match,"a"|"b">)=>(state.pairs[m.a]?.label??"Earlier match winner")+" vs "+(state.pairs[m.b]?.label??"Earlier match winner");
const stage=(m:Match)=>m.pool!==undefined?poolName(m.pool):m.stage==="knockout"?"Knockout · Round "+m.round:"Round "+m.round;

export function CourtChangeList({state,changes}:{state:RunState;changes:CourtChange[]}){
  return <div className="es-court-change-review"><ul>{changes.map(change=><li key={change.id}>
    <b>{label(state,change)}</b><span>{change.before?change.before.time+" · "+change.before.court:"Not assigned"} → {change.after.time} · {change.after.court}</span>
  </li>)}</ul></div>;
}

export default function LiveCourtRehearsal({courtNavigation,snapshot,visible,board,openBoard,onReview,onExit,onFullRehearsal}:{
  courtNavigation?:CourtBoardNavigation;snapshot:CourtRehearsalSnapshot;visible:boolean;board:boolean;openBoard:()=>void;onReview:(proposal:CourtRehearsalProposal)=>void;onExit:()=>void;onFullRehearsal:()=>void;
}){
  const [state,setState]=useState(snapshot.state);
  const [history,setHistory]=useState<RunState[]>([]);
  const [editing,setEditing]=useState<string>();
  const [delayFor,setDelayFor]=useState<string>();
  const [feedback,setFeedback]=useState("");
  const [ownDay,setOwnDay]=useState(snapshot.day);
  const check={day:snapshot.day,division:snapshot.division,plan:snapshot.plan,peers:snapshot.peers,
    players:useMemo(()=>new Map(snapshot.players),[snapshot.players])};
  const batch=rehearsalCourtBatch(snapshot.state,state);
  const reviewed=batch.slots.length?checkCourtBatch(snapshot.state,batch,check):undefined;
  const changes=reviewed?.ok?reviewed.changes:[];
  const current=state.matches.find(m=>m.id===editing);
  const delayMatch=state.matches.find(m=>m.id===delayFor&&m.court&&m.time&&!courtMatchLocked(state,m));
  const assigned=state.matches.filter(m=>m.court&&m.time);
  const days=[...new Set([...(snapshot.plan?.days??[snapshot.day]),...assigned.map(m=>m.date??snapshot.day)])].sort();
  const preferredDay=courtNavigation?.day||ownDay;
  const selectedDay=days.includes(preferredDay)?preferredDay:days[0];
  const unassigned=state.matches.filter(m=>!m.court||!m.time);
  const locked=state.matches.filter(m=>courtMatchLocked(state,m)).length;
  function preview(edit:CourtEdit){
    const checked=checkCourtEdit(state,edit,check);
    if(!checked.ok)return checked;
    const next={...state,matches:checked.matches,courtMinutes:{...state.courtMinutes,[checked.stage]:checked.minutes}};
    if(rehearsalCourtBatch(snapshot.state,next).slots.length>MAX_COURT_BATCH)return {ok:false as const,error:"Review at most "+MAX_COURT_BATCH+" moves at a time."};
    return {...checked,next};
  }
  function action(m:Match){
    const frozen=courtMatchLocked(state,m);
    return <div className="es-court-fixture-actions es-copy-match-actions">
      <small>{stage(m)}{frozen?" · Locked":""}</small>
      {m.outcome&&<strong>{outcomeText(m.outcome)}</strong>}
      {!frozen&&<button className="es-secondary" type="button" onClick={()=>setEditing(m.id)}>{m.court?"Move":"Assign court"}</button>}
    </div>;
  }
  if(!visible)return null;
  return <section className="es-run-card es-live-court-board" aria-label="Live court rehearsal">
    <RehearsalHeading title="Rehearse court changes" label="Private copy of Live"
      summary={snapshot.name+" · "+displayDate(selectedDay)+" · "+locked+(locked===1?" match locked.":" matches locked.")}>
      {!board&&<button className="es-primary" type="button" onClick={openBoard}>Open rehearsal court board</button>}
      {board&&changes.length>0&&<button className="es-primary" type="button" onClick={()=>onReview({division:snapshot.division,revision:snapshot.revision,batch})}>Review changes in Live</button>}
      <button className="es-secondary" type="button" onClick={onExit}>Back to Live courts</button>
      <button className="es-back" type="button" onClick={onFullRehearsal}>Use full rehearsal</button>
    </RehearsalHeading>
    {board&&<>
      <p role="status">{feedback||"No live changes applied."}</p>
      {reviewed&&!reviewed.ok&&<p className="es-error" role="alert">{reviewed.error}</p>}
      {changes.length>0&&<details className="es-connected-surface"><summary>{changes.length} proposed {changes.length===1?"move":"moves"}</summary><CourtChangeList state={state} changes={changes}/></details>}
      {history.length>0&&<button className="es-back" type="button" onClick={()=>{setState(history.at(-1)!);setHistory(history.slice(0,-1));setFeedback("Last rehearsal move undone.");}}>Undo last rehearsal move</button>}
      {days.length>1&&<label>Event day<select value={selectedDay} onChange={e=>(courtNavigation?.onDay??setOwnDay)(e.target.value)}>{days.map(d=><option key={d} value={d}>{displayDate(d)}</option>)}</select></label>}
      <CourtTimeline courtFilter={courtNavigation?.court} onCourtFilter={courtNavigation?.onCourt} courtChoices={snapshot.plan?.courts} items={assigned.filter(m=>(m.date??snapshot.day)===selectedDay).map(m=>({id:m.id,court:m.court!,courtId:m.courtId??resolveCourt(snapshot.plan,m)?.id,time:m.time!,title:label(state,m),
        state:m.outcome?"Finished":m.startedAt?"In play":"Upcoming",action:action(m),
        delay:courtMatchLocked(state,m)?undefined:()=>setDelayFor(m.id)}))}/>
      {delayMatch&&<CourtDelayPanel court={delayMatch.court!} time={delayMatch.time!} practice
        scope="This checks later matches in this division on the same court. Live will not change."
        onClose={()=>setDelayFor(undefined)}
        preview={async minutes=>{
          const edit=delayEdit(state,delayMatch,minutes);
          if("error" in edit)return edit;
          const result=preview(edit.value);
          return result.ok?{value:delayReview(state,result.changes)}:{error:result.error};
        }}
        confirm={async(minutes,review)=>{
          const edit=delayEdit(state,delayMatch,minutes);
          if("error" in edit)return edit;
          const result=preview(edit.value);
          if(!result.ok||delayReview(state,result.changes).receipt!==review.receipt)
            return {error:"The rehearsal changed. Preview the delay again.",stale:true};
          setHistory([...history,state]);setState(result.next);
          setFeedback(result.changes.length+" "+(result.changes.length===1?"match moved":"matches moved")+" in rehearsal. Live is unchanged.");
          return {value:undefined};
        }}/>}
      {unassigned.length>0&&<details className="es-connected-surface"><summary>Needs a court · {unassigned.length}</summary><ul className="es-run-matches">
        {unassigned.map(m=><li key={m.id}><strong>{label(state,m)}</strong>{action(m)}</li>)}</ul></details>}
      {current&&!courtMatchLocked(state,current)&&<WorkspacePanel title={current.court?"Move match in rehearsal":"Assign court in rehearsal"} onClose={()=>setEditing(undefined)}>
        <MatchCourtEditor key={current.id} match={current} state={state} busy={false} practice extraCourts={snapshot.plan?.courts.map(c=>c.name)}
          check={async edit=>preview(edit)} apply={edit=>{
            const result=preview(edit);
            if(!result.ok){setFeedback(result.error);setEditing(undefined);return;}
            setHistory([...history,state]);setState(result.next);setEditing(undefined);
            setFeedback(result.changes.length+" "+(result.changes.length===1?"match moved":"matches moved")+" in rehearsal. Live is unchanged.");
          }}/>
      </WorkspacePanel>}
    </>}
  </section>;
}

