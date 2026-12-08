import { isEventId } from "../events/model.ts";
import type { Plan } from "../scheduling/planner.ts";
import { clockMinutes } from "./live-pools.ts";
import type { Match, RunState } from "./round-robin.ts";

export type CourtProposal={division:string;plan:string;eventRevision:number;scheduleRevision:number;
  a:string;b:string;date:string;court:string;start:number};

export function readCourtProposal(v:unknown):CourtProposal|null {
  if(!v||typeof v!=="object"||Array.isArray(v))return null;
  const p=v as Record<string,unknown>;
  if(!isEventId(p.division)||!isEventId(p.a)||!isEventId(p.b)||p.a===p.b||
    typeof p.plan!=="string"||p.plan.length>100||typeof p.court!=="string"||!p.court||p.court.length>30||
    typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||
    ![p.eventRevision,p.scheduleRevision,p.start].every(x=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0)||
    Number(p.start)>=1440)return null;
  return p as CourtProposal;
}

export function matchForCourtProposal(state:RunState,proposal:CourtProposal) {
  const a=state.pairs.findIndex(x=>x.id===proposal.a),b=state.pairs.findIndex(x=>x.id===proposal.b);
  if(a<0||b<0)return undefined;
  return state.matches.find(m=>m.stage!=="knockout"&&(m.a===a&&m.b===b||m.a===b&&m.b===a));
}

export function validateCourtProposal(state:RunState,p:CourtProposal,plan:Plan,eventDate:string):
  {ok:true;target:Match;matches:Match[]}|{ok:false;reason:string} {
  const fail=(reason:string)=>({ok:false as const,reason});
  const duration=state.pools?.minutes;
  if(!duration||state.pools?.knockout||state.matches.some(m=>m.outcome||m.startedAt||!m.court||!m.time||m.date&&m.date!==eventDate))
    return fail("Assign pool court times first. This type of move is available before scoring starts.");
  const target=matchForCourtProposal(state,p);
  if(!target)return fail("These two confirmed pairs don’t have a matching live pool fixture.");
  if(p.date!==eventDate||plan.days.length!==1||plan.days[0]!==eventDate)
    return fail("This live preview supports a single event day only.");
  const court=plan.courts.find(c=>c.name===p.court);
  if(!court||!state.matches.some(m=>m.court===p.court))
    return fail("That court is not in the current live court assignment.");
  const rule=plan.rules.find(r=>r.division===p.division);
  const rest=rule?.rest??plan.timing?.rest;
  if(rule&&rule.minutes!==duration)return fail("The live match length differs from the checked court plan.");
  if(rest===undefined)return fail("Set the minimum rest time in the private court plan before using this move.");
  const end=p.start+duration;
  if(target.court===p.court&&clockMinutes(target.time!)===p.start)return fail("That match already has this court and time.");
  if(rule&&(!rule.days.includes(p.date)||p.start<rule.start||end>rule.end))
    return fail("That slot is outside the division’s planned hours.");
  if(!plan.windows.some(w=>w.date===p.date&&w.court===court.id&&w.start<=p.start&&end<=w.end)||
    plan.bookings.some(b=>b.date===p.date&&b.court===court.id&&p.start<b.start+b.minutes&&b.start<end))
    return fail("That court is reserved or closed at the proposed time.");
  for(const m of state.matches){
    if(m.id===target.id)continue;
    const start=clockMinutes(m.time!),finish=start+duration;
    if(m.court===p.court&&p.start<finish&&start<end)return fail("Another live match already uses that court.");
    if([m.a,m.b].some(pair=>pair===target.a||pair===target.b)){
      if(p.start<finish+rest&&start<end+rest)return fail("A pair has another match or needs more rest at that time.");
    }
  }
  const updated={...target,court:p.court,courtId:court.id,time:String(Math.floor(p.start/60)).padStart(2,"0")+":"+String(p.start%60).padStart(2,"0")};
  return {ok:true,target:updated,matches:state.matches.map(m=>m.id===target.id?updated:m)};
}
