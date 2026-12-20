import { deriveAttentionV6, type AttentionView } from "./attention-v6.ts";
import {attentionBookingKey,type AttentionConflict} from "../scheduling/attention-conflicts.ts";
import type { CloseoutDivision } from "../tournaments/event-closeout.ts";

type ScheduleSignal={
  division:string;match:string;matchCode:string;revision:number;
  state:"Upcoming"|"In play"|"Awaiting score"|"Finished";
  ready:boolean;reservation:boolean;court?:string|null;time?:string|null;
  officialReport:boolean;officialFlag:boolean;
  courtId?:string|null;day?:string;minutes?:number;
};

type CourtEvidence={basis?:string;courts:readonly {id:string}[];days:readonly string[];conflicts?:ReadonlyMap<string,AttentionConflict>};
type ConflictCoverage="booked-courts-only"|"not-checked";

const key=(row:ScheduleSignal)=>JSON.stringify([row.division,row.match]);
/** Only authoritative, identified bookings. Never infer a shared player, planned
 * finish of an in-play match, or a collision from a provisional reservation.
 * Active-active collisions use explicit in-play state; future-future collisions
 * use confirmed booking times and slot durations, not ETA. */
function bookedCourtConflicts(rows:readonly ScheduleSignal[],evidence?:CourtEvidence){
  const found=new Set<string>();
  const coverage:ConflictCoverage=evidence?.basis&&evidence.courts.length&&evidence.days.length?"booked-courts-only":"not-checked";
  if(coverage==="not-checked"||!evidence)return {found,coverage};
  const courts=new Set(evidence.courts.map(c=>c.id)),days=new Set(evidence.days);
  const buckets=new Map<string,{row:ScheduleSignal;start:number;end:number}[]>();
  for(const row of rows){
    if(!row.ready||row.reservation||!row.courtId||!courts.has(row.courtId)||!row.day||!days.has(row.day)||
      (row.state!=="Upcoming"&&row.state!=="In play")||!row.court||!row.time||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(row.time))continue;
    const [h,m]=row.time.split(":").map(Number),start=h*60+m;
    const duration=row.minutes;
    if(!Number.isInteger(duration)||duration===undefined||duration<5||duration>120||start+duration>1440)continue;
    const bucket=JSON.stringify([row.day,row.courtId]);
    const list=buckets.get(bucket)??[];list.push({row,start,end:start+duration});buckets.set(bucket,list);
  }
  for(const list of buckets.values()){
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i],b=list[j];
      if(a.row.state==="In play"&&b.row.state==="In play"||
        a.row.state==="Upcoming"&&b.row.state==="Upcoming"&&a.start<b.end&&b.start<a.end){
        found.add(key(a.row));found.add(key(b.row));
      }
    }
  }
  return {found,coverage};
}

/** Correlate the two organiser reads by exact run revision and match count.
 * If the desk cannot represent a division, or a concurrent edit changed a
 * revision, do not present stale tasks as actionable. Team sub-matches and
 * participant/rest/official conflicts are outside this coverage. No private roster data returned.
 */
export function attentionFromSnapshots(divisions:readonly CloseoutDivision[],rows:readonly ScheduleSignal[],evidence?:CourtEvidence):AttentionView & {conflictCoverage:ConflictCoverage;teamCoverage:"not-checked"} {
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
  const conflicts=bookedCourtConflicts(rows.filter(r=>supported.has(r.division)),evidence);
  // Unexpected division rows also signal incomplete coverage, never additional tasks.
  const result=deriveAttentionV6(signals,rows.filter(r=>supported.has(r.division)||!known.has(r.division)).map(r=>({
    id:r.match,divisionId:r.division,matchCode:r.matchCode,state:r.state,ready:r.ready,reservation:r.reservation,
    hasBooking:Boolean(r.court&&r.time),officialReport:r.officialReport,officialFlag:r.officialFlag,confirmedConflict:conflicts.found.has(key(r)),conflict:evidence?.conflicts?.get(attentionBookingKey(r.division,r.match)),
  })));
  return {...result,conflictCoverage:conflicts.coverage,teamCoverage:"not-checked"};
}
