import { timeMinutes, timeText, type Plan } from "../scheduling/planner.ts";
import type { Match, RunState } from "./round-robin.ts";

type Stage="play"|"knockout";
const stage=(match:Match):Stage=>match.stage==="knockout"?"knockout":"play";
const validMinutes=(value:unknown):value is number=>typeof value==="number"&&Number.isInteger(value)&&value>=5&&value<=120;
export function courtMinutes(state:RunState,match:Match){
  return state.courtMinutes?.[stage(match)]??(match.stage!=="knockout"?state.pools?.minutes:undefined);
}
export type CourtEdit={match:string;court:string;time:string;minutes?:number;shiftLater:boolean};
export type CourtChange={id:string;a:number;b:number;before?:{court:string;time:string};after:{court:string;time:string}};
type Peer={name:string;state:RunState};
type Check={day:string;division:string;plan?:Plan;peers?:Peer[];players?:Map<string,string[]>};
const slot=(match:Match)=>match.time&&match.court?{time:match.time,court:match.court}:undefined;
const sameCourt=(a:string,b:string)=>a.trim().toLowerCase()===b.trim().toLowerCase();
export function readCourtEdit(raw:Record<string,unknown>):CourtEdit|null{
  const {match,court,time,minutes,shiftLater}=raw;
  return typeof match==="string"&&match.length<=80&&typeof court==="string"&&!!court.trim()&&court.trim().length<=30&&
    typeof time==="string"&&Number.isFinite(timeMinutes(time))&&(minutes===undefined||validMinutes(minutes))&&typeof shiftLater==="boolean"?
    {match,court:court.trim(),time,minutes,shiftLater}:null;
}

export function checkCourtEdit(state:RunState,edit:CourtEdit,check:Check){
  const fail=(error:string)=>({ok:false as const,error});
  const target=state.matches.find(m=>m.id===edit.match);
  if(!target||target.outcome||target.startedAt||target.stage!=="knockout"&&state.pools?.knockout)return fail("Only matches that haven’t started or been scored can move.");
  const known=courtMinutes(state,target);
  const hasExisting=state.matches.some(m=>stage(m)===stage(target)&&slot(m));
  if(hasExisting&&!known)return fail("The slot length of this older schedule is unknown. Regenerate the schedule before play starts to enable individual changes.");
  if(known&&edit.minutes!==undefined&&known!==edit.minutes)return fail("Use the existing match slot length for this division.");
  const rule=check.plan?.rules.find(r=>r.division===check.division);
  const duration=known??edit.minutes??(target.stage!=="knockout"?rule?.minutes??check.plan?.timing?.minutes:undefined);
  if(!validMinutes(duration))return fail("Choose a slot length between 5 and 120 minutes.");
  const old=slot(target),start=timeMinutes(edit.time);
  if(old&&sameCourt(old.court,edit.court)&&old.time===edit.time)return fail("Choose a different court or time.");
  const canonicalCourt=check.plan?.courts.find(c=>sameCourt(c.name,edit.court))?.name??
    state.matches.find(m=>m.court&&sameCourt(m.court,edit.court))?.court??edit.court;
  const updated={...target,court:canonicalCourt,time:edit.time};
  const changed=new Map<string,Match>([[target.id,updated]]);
  if(edit.shiftLater){
    if(!old||!sameCourt(old.court,edit.court)||start<=timeMinutes(old.time))return fail("Move this match later on the same court to also delay its following matches.");
    const offset=start-timeMinutes(old.time);
    for(const m of state.matches){
      if(m.id===target.id||!m.court||!m.time||!sameCourt(m.court,old.court)||timeMinutes(m.time)<=timeMinutes(old.time))continue;
      if(m.outcome||m.startedAt||m.stage!=="knockout"&&state.pools?.knockout)return fail("A later match on this court has already started, been scored, or is locked.");
      changed.set(m.id,{...m,time:timeText(timeMinutes(m.time)+offset)});
    }
    if(changed.size>100)return fail("This delay affects too many matches. Review a smaller change.");
  }
  const matches=state.matches.map(m=>changed.get(m.id)??m);
  const overlaps=(s:number,e:number,ns:number,ne:number,rest=0)=>s<ne+rest&&ns<e+rest;
  const players=(s:RunState,m:Match)=>[m.a,m.b].flatMap(i=>check.players?.get(s.pairs[i]?.id)??[]);
  const rest=rule?.rest??check.plan?.timing?.rest??0;
  for(const m of changed.values()){
    const length=stage(m)===stage(target)?duration:courtMinutes(state,m);
    const begin=timeMinutes(m.time!);
    if(!length||!Number.isFinite(begin)||begin+length>1440)return fail("The new time or slot length doesn’t fit the event day.");
    const end=begin+length;
    if(check.plan){
      const court=check.plan.courts.find(c=>sameCourt(c.name,m.court!));
      if(!court)return fail("That court is not in the saved court plan.");
      if(!check.plan.windows.some(w=>w.date===check.day&&w.court===court.id&&w.start<=begin&&end<=w.end)||
        check.plan.bookings.some(b=>b.date===check.day&&b.court===court.id&&overlaps(begin,end,b.start,b.start+b.minutes)))
        return fail("That court is closed or reserved at the proposed time.");
      if(rule&&(!rule.days.includes(check.day)||begin<rule.start||end>rule.end))return fail("That slot is outside the division’s planned hours.");
    }
    for(const n of matches){
      if(n.id===m.id||!n.time||!n.court)continue;
      const otherLength=stage(n)===stage(target)?duration:courtMinutes(state,n);
      const shared=[m.a,m.b].some(i=>i>=0&&(i===n.a||i===n.b));
      const ordered=stage(n)!==stage(m)||m.stage==="knockout"&&m.round!==n.round;
      if(!ordered&&!shared&&!sameCourt(n.court,m.court!))continue;
      if(!otherLength)return fail("An existing fixture has an unknown slot length, so this change cannot be checked.");
      const ns=timeMinutes(n.time),ne=ns+otherLength;
      if(ordered){
        const first=stage(n)!==stage(m)?m.stage!=="knockout":m.round<n.round;
        if(first?end>ns:ne>begin)return fail("Keep pool play and knockout rounds in order.");
      }
      if(sameCourt(n.court,m.court!)&&overlaps(begin,end,ns,ne))return fail(m.time+" · "+m.court+" is already booked for another match.");
      if(shared&&overlaps(begin,end,ns,ne,rest))return fail("A pair is already playing or needs more rest at that time.");
    }
    const own=players(state,m);
    for(const peer of check.peers??[])for(const n of peer.state.matches){
      if(!n.court||!n.time)continue;
      const common=players(peer.state,n).some(id=>own.includes(id)),court=sameCourt(n.court,m.court!);
      if(!court&&!common)continue;
      const length=courtMinutes(peer.state,n);
      if(!length)return fail("There is a fixture with an unknown slot length in "+peer.name+".");
      const ns=timeMinutes(n.time);
      if(court&&overlaps(begin,end,ns,ns+length))return fail("This court is occupied by "+peer.name+".");
      if(common&&overlaps(begin,end,ns,ns+length,rest))return fail("A player has another match or needs more rest in "+peer.name+".");
    }
  }
  const changes: CourtChange[]=state.matches.flatMap(m=>{
    const after=changed.get(m.id);
    return after?[{id:m.id,a:m.a,b:m.b,before:slot(m),after:slot(after)!}]:[];
  });
  return {ok:true as const,matches,minutes:duration,stage:stage(target),changes};
}
