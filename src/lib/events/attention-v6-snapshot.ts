import { deriveAttentionV6, type AttentionView } from "./attention-v6.ts";
import type { CloseoutDivision } from "../tournaments/event-closeout.ts";

type ScheduleSignal={
  division:string;match:string;matchCode:string;revision:number;
  state:"Upcoming"|"In play"|"Awaiting score"|"Finished";
  ready:boolean;reservation:boolean;court?:string|null;time?:string|null;
  officialReport:boolean;officialFlag:boolean;
};

/** Correlate the two organiser reads by exact run revision and match count.
 * If the desk cannot represent a division, or a concurrent edit changed a
 * revision, do not present stale tasks as actionable. Team sub-match and
 * conflict evidence are outside v6a coverage. No private roster data returned.
 */
export function attentionFromSnapshots(divisions:readonly CloseoutDivision[],rows:readonly ScheduleSignal[]):AttentionView & {conflictCoverage:"not-checked";teamCoverage:"not-checked"} {
  const bucket=new Map<string,ScheduleSignal[]>();
  for(const row of rows){const group=bucket.get(row.division)??[];group.push(row);bucket.set(row.division,group);}
  const signals=divisions.map(d=>{
    const group=bucket.get(d.id)??[];
    const covered=d.kind!=="team"&&d.block!=="unsupported"&&d.block!=="setup"&&d.block!=="roster"&&
      Boolean(d.locked)&&d.liveRevision!==null&&d.total>0&&group.length===d.total&&
      new Set(group.map(r=>r.match)).size===group.length&&group.every(r=>r.revision===d.liveRevision);
    return {id:d.id,name:d.name,coverage:covered?"complete" as const:"unavailable" as const,closeout:d.block};
  });
  const supported=new Set(signals.filter(d=>d.coverage==="complete").map(d=>d.id));
  const known=new Set(signals.map(d=>d.id));
  // Unexpected division rows also signal incomplete coverage, never additional tasks.
  const result=deriveAttentionV6(signals,rows.filter(r=>supported.has(r.division)||!known.has(r.division)).map(r=>({
    id:r.match,divisionId:r.division,matchCode:r.matchCode,state:r.state,ready:r.ready,reservation:r.reservation,
    hasBooking:Boolean(r.court&&r.time),officialReport:r.officialReport,officialFlag:r.officialFlag,confirmedConflict:false,
  })));
  return {...result,conflictCoverage:"not-checked",teamCoverage:"not-checked"};
}
