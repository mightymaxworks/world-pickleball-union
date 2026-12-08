import {timeMinutes,timeText} from "@/lib/scheduling/planner";
import {courtMinutes,type CourtChange,type CourtEdit} from "@/lib/tournaments/court-board";
import type {Match,RunState} from "@/lib/tournaments/round-robin";
import type {DelayReview,DelayResult} from "./court-delay-panel";

export function delayEdit(state:RunState,match:Match,minutes:number):DelayResult<CourtEdit>{
  const time=match.time?timeMinutes(match.time)+minutes:Infinity;
  if(!match.court||!Number.isInteger(minutes)||minutes<1||minutes>180||!Number.isFinite(time)||time>=1440)
    return {error:"Choose a delay that fits within this event day."};
  const length=courtMinutes(state,match);
  return {value:{match:match.id,court:match.court, courtId:match.courtId,date:match.date,time:timeText(time),shiftLater:true,...(length?{minutes:length}:{})}};
}
export function delayReview(state:RunState,changes:CourtChange[]):DelayReview{
  const label=(i:number)=>state.pairs[i]?.label??"Earlier match winner";
  return {receipt:JSON.stringify(changes),changes:changes.map(c=>({
    id:c.id,label:label(c.a)+" vs "+label(c.b),before:c.before?.time??"Unassigned",after:c.after.time,
  }))};
}
