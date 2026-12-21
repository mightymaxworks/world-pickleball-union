import {changeRotationRun,type RotationRun,type RotationCommand} from "./rotation-run.ts";
import {startRecoveryIssue,type CourtBooking} from "../scheduling/shared-courts.ts";

export type RotationMatchCommand=Exclude<RotationCommand,{action:"replace-round"}>;
const statusOf=(status:string)=>status==="planned"?"scheduled":status==="started"?"playing":"complete";
const invalid=(reason:string)=>({status:"invalid" as const,reason});

/** Internal match transition. The run and court lease must describe the same
 * fixtures before we accept a score. Actual recovery uses all event divisions,
 * not just the rotation's proposed timetable. */
export function prepareRotationLiveTransition(run:RotationRun,expected:number,division:string,bookings:CourtBooking[],peers:CourtBooking[],command:RotationMatchCommand,now:string){
 if(!command||!["start","score","correct"].includes(command.action)||!Number.isFinite(Date.parse(now)))return invalid("Choose a valid match action.");
 const matches=run.rounds.flatMap(r=>r.matches);
 if(bookings.length!==matches.length||new Set(bookings.map(b=>b.id)).size!==matches.length||
   bookings.some(b=>b.division!==division||!matches.some(m=>m.id===b.id&&statusOf(m.status)===b.status)||
     (b.status==="complete"?!b.finishedAt||!Number.isFinite(Date.parse(b.finishedAt)):b.finishedAt!==undefined)))
   return invalid("The saved matches and court reservations differ. Review the court board.");
 const result=changeRotationRun(run,expected,command);
 if(result.status!=="ready")return result;
 const match=matches.find(m=>m.id===command.fixture)!;
 const target=bookings.find(b=>b.id===command.fixture)!;
 // A first score is also a start; no separate 'lock match' action is required.
 if(match.status==="planned"){
   const issue=startRecoveryIssue(target,[...bookings,...peers],now);
   if(issue)return invalid(issue);
 }
 if(command.action==="score"&&match.status==="started"){
   // Already-started matches can finish even if the schedule is running late.
   // An overlapping active match is still unsafe; an actual prior finish's
   // rest time is relevant at start, not when completing an in-play match.
   const issue=startRecoveryIssue(target,[...bookings,...peers].filter(b=>b.status==="playing"),now);
   if(issue)return invalid(issue);
 }
 return {...result,finishedAt:command.action==="score"?now:undefined};
}
