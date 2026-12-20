/** Pure presentation model. Sources must be organiser-scoped server snapshots.
 * No clock inference, sport commands, private player information or result writes.
 * An upcoming match is not a missing result; a reservation is not a booking error.
 */
import type {AttentionConflict} from "../scheduling/attention-conflicts.ts";

export type AttentionReason = AttentionConflict
  | "official-report" | "official-flag" | "finished-without-result"
  | "plan-booking" | "draw-review" | "result-correction" | "publication-review";

type MatchSignal = {
  id:string; divisionId:string; matchCode:string;
  state:"Upcoming"|"In play"|"Awaiting score"|"Finished";
  ready:boolean; reservation:boolean; hasBooking:boolean;
  officialReport:boolean; officialFlag:boolean; confirmedConflict:boolean; conflict?:AttentionConflict;
};
type DivisionSignal = {
  id:string; name:string; coverage:"complete"|"partial"|"unavailable";
  closeout:"unsupported"|"setup"|"roster"|"scores"|"draw"|"publish"|"correction"|null;
};
export type AttentionItem={
  id:string;divisionId:string;divisionName:string;matchId?:string;matchCode?:string;
  team?:{fixture:string;line:string;proposal?:{revision:number;title:string}};
  recommendation?:{id:string;day:string;title:string;time:string};
  reason:AttentionReason;lane:"action"|"planning";priority:number;
};
export type AttentionView={
  items:AttentionItem[];unknownDivisionIds:string[];
  status:"action-needed"|"planning-needed"|"incomplete-coverage"|"no-detected-actions";
};

/** Report partial observations rather than implying an event is clear.
 * Exact evidence from a partially covered division is still actionable; the
 * caller must expose unknown coverage alongside tasks. No fallback to aggregate
 * missingScores/missingCourts counts, which include ordinary future fixtures.
 */
export function deriveAttentionV6(divisions:readonly DivisionSignal[],matches:readonly MatchSignal[]):AttentionView {
  const byDivision=new Map(divisions.map(d=>[d.id,d]));
  const items=new Map<string,AttentionItem>();
  const unknown=new Set(divisions.filter(d=>d.coverage!=="complete"||d.closeout==="unsupported"||d.closeout==="setup"||d.closeout==="roster").map(d=>d.id));
  const emit=(d:DivisionSignal,reason:AttentionReason,lane:AttentionItem["lane"],priority:number,m?:MatchSignal)=>{
    const id=JSON.stringify([d.id,m?.id??null,reason]);
    items.set(id,{id,divisionId:d.id,divisionName:d.name,reason,lane,priority,...(m?{matchId:m.id,matchCode:m.matchCode}:{})});
  };
  for(const m of matches){
    const d=byDivision.get(m.divisionId);
    if(!d){unknown.add(m.divisionId);continue;}
    if(d.coverage==="unavailable"){unknown.add(d.id);continue;}
    if(m.state==="Finished")continue;
    if(m.officialReport)emit(d,"official-report","action",10,m);
    else if(m.officialFlag)emit(d,"official-flag","action",15,m);
    else if(m.state==="Awaiting score")emit(d,"finished-without-result","action",20,m);
    else if(m.confirmedConflict||m.conflict)emit(d,m.confirmedConflict?"court-conflict":m.conflict!,"action",25,m);
    else if(m.state==="Upcoming"&&m.ready&&!m.reservation&&!m.hasBooking)emit(d,"plan-booking","planning",50,m);
  }
  for(const d of divisions){
    if(d.coverage==="unavailable")continue;
    if(d.closeout==="correction")emit(d,"result-correction","action",5);
    else if(d.closeout==="draw")emit(d,"draw-review","action",30);
    else if(d.closeout==="publish")emit(d,"publication-review","action",40);
  }
  const ordered=[...items.values()].sort((a,b)=>a.priority-b.priority||a.divisionId.localeCompare(b.divisionId)||a.id.localeCompare(b.id));
  return {items:ordered,unknownDivisionIds:[...unknown].sort(),
    status:ordered.some(t=>t.lane==="action")?"action-needed":ordered.length?"planning-needed":unknown.size?"incomplete-coverage":"no-detected-actions"};
}
