import { scheduleParticipants } from "./live-pools.ts";
import {venueMinute} from "../scheduling/court-recommendations.ts";
import { participantOverlap,unresolvedCrossEntry } from "../scheduling/participant-overlap.ts";
import { isCalendarDate } from "../events/competition.ts";
import { timeMinutes, timeText, type Plan } from "../scheduling/planner.ts";
import type { Match, RunState } from "./round-robin.ts";

type Stage="play"|"knockout";
const stage=(match:Match):Stage=>match.stage==="knockout"?"knockout":"play";
const validMinutes=(value:unknown):value is number=>typeof value==="number"&&Number.isInteger(value)&&value>=5&&value<=120;
export function courtMinutes(state:RunState,match:Match){
  return state.courtMinutes?.[stage(match)]??(match.stage!=="knockout"?state.pools?.minutes:undefined);
}
export type CourtEdit={match:string;court:string;courtId?:string;date?:string;time:string;minutes?:number;shiftLater:boolean};
type Slot={court:string;time:string;courtId?:string;date?:string};
export type CourtChange={id:string;a:number;b:number;before?:Slot;after:Slot};
export type CourtPeer={division?:string;name:string;day?:string;state:RunState};
type Check={day:string;division:string;plan?:Plan;peers?:CourtPeer[];players?:Map<string,string[]>;observedTimezone?:string};
const slot=(match:Match):Slot|undefined=>match.time&&match.court?{time:match.time,court:match.court,
  ...(match.date?{date:match.date}:{}),...(match.courtId?{courtId:match.courtId}:{})}:undefined;
export const courtNameKey=(name:string)=>name.trim().toLowerCase();
export function resolveCourt(plan:Plan|undefined,match:{court?:string;courtId?:string}){
  return plan?.courts.find(c=>match.courtId?c.id===match.courtId:courtNameKey(c.name)===courtNameKey(match.court??""));
}
export function sameScheduledCourt(plan:Plan|undefined,a:{court?:string;courtId?:string},b:{court?:string;courtId?:string}){
  const x=a.courtId??resolveCourt(plan,a)?.id,y=b.courtId??resolveCourt(plan,b)?.id;
  return x&&y?x===y:!!a.court&&!!b.court&&courtNameKey(a.court)===courtNameKey(b.court);
}
const dayOf=(m:Match,fallback:string)=>m.date??fallback;
const absolute=(date:string,local:number)=>Date.parse(date+"T00:00:00Z")/60000+local;
function placement(target:Match,edit:CourtBatchSlot,check:Check):Match|undefined{
  const court=resolveCourt(check.plan,edit);
  if(edit.courtId&&!court)return;
  const date=edit.date??dayOf(target,check.day);
  if(date!==check.day&&!check.plan?.days.includes(date))return;
  return {...target,court:court?.name??(target.court&&courtNameKey(target.court)===courtNameKey(edit.court)?target.court:edit.court),courtId:court?.id,
    date:edit.date??target.date,time:edit.time};
}
export function readCourtEdit(raw:Record<string,unknown>):CourtEdit|null{
  const {match,court,courtId,date,time,minutes,shiftLater}=raw;
  return typeof match==="string"&&match.length<=80&&typeof court==="string"&&!!court.trim()&&court.trim().length<=40&&(courtId===undefined||typeof courtId==="string"&&/^[a-zA-Z0-9_-]{1,48}$/.test(courtId))&&
    (date===undefined||typeof date==="string"&&isCalendarDate(date))&&
    typeof time==="string"&&Number.isFinite(timeMinutes(time))&&(minutes===undefined||validMinutes(minutes))&&typeof shiftLater==="boolean"?
    {match,court:court.trim(),courtId,date,time,minutes,shiftLater}:null;
}

const fail=(error:string)=>({ok:false as const,error});
export const courtMatchLocked=(state:RunState,match:Match)=>!!(match.outcome||match.startedAt||match.finishedAt||match.officialReport||match.stage!=="knockout"&&state.pools?.knockout);
export const MAX_COURT_BATCH=100;
export type CourtBatchSlot={match:string;court:string;courtId?:string;date?:string;time:string};
export type CourtBatch={slots:CourtBatchSlot[];minutes?:RunState["courtMinutes"]};
export type CourtRehearsalSnapshot={
  division:string;name:string;day:string;timezone:string;revision:number;
  state:RunState;plan?:Plan;peers:CourtPeer[];players:[string,string[]][];
};
export type CourtRehearsalProposal={division:string;revision:number;batch:CourtBatch};

export function readCourtBatch(input:unknown):CourtBatch|null {
  if(!input||typeof input!=="object"||Array.isArray(input))return null;
  const {slots,minutes}=input as Record<string,unknown>;
  if(!Array.isArray(slots)||!slots.length||slots.length>MAX_COURT_BATCH)return null;
  if(minutes!==undefined&&(!minutes||typeof minutes!=="object"||Array.isArray(minutes)||
    Object.entries(minutes).some(([key,value])=>key!=="play"&&key!=="knockout"||!validMinutes(value))))return null;
  const edits=slots.map(slot=>{
    if(!slot||typeof slot!=="object"||Array.isArray(slot))return null;
    const edit=readCourtEdit({match:slot.match,court:slot.court,courtId:slot.courtId,date:slot.date,time:slot.time,shiftLater:false});
    return edit&&{match:edit.match,court:edit.court,time:edit.time,...(edit.courtId?{courtId:edit.courtId}:{}),...(edit.date?{date:edit.date}:{})};
  });
  if(!edits.every(edit=>edit!==null)||new Set(edits.map(edit=>edit.match)).size!==edits.length)return null;
  return {slots:edits,minutes:minutes as CourtBatch["minutes"]};
}

export function rehearsalCourtBatch(original:RunState,scenario:RunState):CourtBatch {
  const initial=new Map(original.matches.map(m=>[m.id,m]));
  const slots=scenario.matches.flatMap(m=>{
    const before=initial.get(m.id);
    return before&&m.court&&m.time&&(before.court!==m.court||before.time!==m.time)?[{match:m.id,court:m.court,time:m.time}]:[];
  });
  const minutes:NonNullable<CourtBatch["minutes"]>={};
  for(const s of ["play","knockout"] as const){
    if(slots.some(move=>scenario.matches.some(m=>m.id===move.match&&stage(m)===s))&&scenario.courtMinutes?.[s]!==undefined)minutes[s]=scenario.courtMinutes[s];
  }
  return {slots,minutes};
}

export function checkCourtBatch(state:RunState,batch:CourtBatch,check:Check){
  const changed=new Map<string,Match>();
  const durations={...state.courtMinutes};
  for(const edit of batch.slots){
    const target=state.matches.find(m=>m.id===edit.match);
    if(!target||courtMatchLocked(state,target))return fail("Only matches that haven’t started or been scored can move. Start a new rehearsal from Live.");
    const current=slot(target);
    const proposed=placement(target,edit,check);
    if(!proposed)return fail("Choose an available day and a court in the saved venue plan.");
    if(current&&sameScheduledCourt(check.plan,target,proposed)&&current.time===edit.time&&dayOf(target,check.day)===dayOf(proposed,check.day))continue;
    const key=stage(target),known=courtMinutes(state,target),requested=batch.minutes?.[key];
    if(known&&requested!==undefined&&known!==requested)return fail("The live slot length has changed. Start a new rehearsal from Live.");
    if(!known&&state.matches.some(m=>stage(m)===key&&slot(m)))return fail("An existing schedule has an unknown slot length, so these moves cannot be checked.");
    const duration=known??requested;
    if(!validMinutes(duration))return fail("Choose a valid match slot length before reviewing these moves.");
    durations[key]=duration;
    changed.set(target.id,proposed);
  }
  if(!changed.size)return fail("There are no court changes to apply.");
  const checked=validateCourtChanges(state,changed,check,m=>durations[stage(m)]??courtMinutes(state,m));
  return checked.ok?{...checked,durations}:checked;
}

export function checkCourtEdit(state:RunState,edit:CourtEdit,check:Check){
  const target=state.matches.find(m=>m.id===edit.match);
  if(!target||courtMatchLocked(state,target))return fail("Only matches that haven’t started or been scored can move.");
  const known=courtMinutes(state,target);
  const hasExisting=state.matches.some(m=>stage(m)===stage(target)&&slot(m));
  if(hasExisting&&!known)return fail("The slot length of this older schedule is unknown. Regenerate the schedule before play starts to enable individual changes.");
  if(known&&edit.minutes!==undefined&&known!==edit.minutes)return fail("Use the existing match slot length for this division.");
  const rule=check.plan?.rules.find(r=>r.division===check.division);
  const duration=known??edit.minutes??(target.stage!=="knockout"?rule?.minutes??check.plan?.timing?.minutes:undefined);
  if(!validMinutes(duration))return fail("Choose a slot length between 5 and 120 minutes.");
  const old=slot(target),start=timeMinutes(edit.time);
  const updated=placement(target,edit,check);
  if(!updated)return fail("Choose an available day and a court in the saved venue plan.");
  const sameDay=dayOf(target,check.day)===dayOf(updated,check.day);
  if(old&&sameDay&&sameScheduledCourt(check.plan,target,updated)&&old.time===edit.time&&target.courtId===updated.courtId)return fail("Choose a different court or time.");
  const changed=new Map<string,Match>([[target.id,updated]]);
  if(edit.shiftLater){
    if(!old||!sameDay||!sameScheduledCourt(check.plan,target,updated)||start<=timeMinutes(old.time))return fail("Move this match later on the same court to also delay its following matches.");
    const offset=start-timeMinutes(old.time);
    for(const m of state.matches){
      if(m.id===target.id||!m.court||!m.time||dayOf(m,check.day)!==dayOf(target,check.day)||!sameScheduledCourt(check.plan,m,target)||timeMinutes(m.time)<=timeMinutes(old.time))continue;
      if(courtMatchLocked(state,m))return fail("A later match on this court has already started, been scored, or is locked.");
      changed.set(m.id,{...m,time:timeText(timeMinutes(m.time)+offset)});
    }
    if(changed.size>MAX_COURT_BATCH)return fail("This delay affects too many matches. Review a smaller change.");
  }
  const checked=validateCourtChanges(state,changed,check,m=>stage(m)===stage(target)?duration:courtMinutes(state,m));
  return checked.ok?{...checked,minutes:duration,stage:stage(target)}:checked;
}

export function checkGeneratedCourtSchedule(state:RunState,scheduled:Match[],duration:number,check:Check){
  const ids=new Set(scheduled.map(m=>m.id));
  const durations=(m:Match)=>ids.has(m.id)?duration:courtMinutes(state,m);
  const identified=scheduled.map(m=>{
    const court=resolveCourt(check.plan,{court:m.court});
    return {...m,court:court?.name??m.court,courtId:court?.id};
  });
  return validateCourtChanges(state,new Map(identified.map(m=>[m.id,m])),check,durations);
}

function validateCourtChanges(state:RunState,changed:Map<string,Match>,check:Check,durationFor:(m:Match)=>number|undefined){
  const rule=check.plan?.rules.find(r=>r.division===check.division);
  const matches=state.matches.map(m=>changed.get(m.id)??m);
  const overlaps=(s:number,e:number,ns:number,ne:number,rest=0)=>s<ne+rest&&ns<e+rest;
  const players=(s:RunState,m:Match)=>scheduleParticipants(s,m).flatMap(i=>check.players?.get(s.pairs[i]?.id)??[]);
  const rest=rule?.rest??check.plan?.timing?.rest??0;
  function completedEnd(match:Match){
    if(!check.observedTimezone||!match.outcome||!match.finishedAt)return;
    const finish=venueMinute(new Date(Math.ceil(Date.parse(match.finishedAt)/60000)*60000).toISOString(),check.observedTimezone);
    return finish?absolute(finish.date,finish.minute):undefined;
  }
  for(const m of changed.values()){
    const length=durationFor(m);
    const day=dayOf(m,check.day),local=timeMinutes(m.time!),localEnd=local+(length??0);
    const begin=absolute(day,local),end=begin+(length??0);
    if(!length||!Number.isFinite(begin)||localEnd>1440)return fail("The new time or slot length doesn’t fit the event day.");
    if(check.plan){
      const court=resolveCourt(check.plan,m);
      if(!court)return fail("That court is not in the saved court plan.");
      if(!check.plan.windows.some(w=>w.date===day&&w.court===court.id&&w.start<=local&&localEnd<=w.end)||
        check.plan.bookings.some(b=>b.date===day&&b.court===court.id&&overlaps(local,localEnd,b.start,b.start+b.minutes)))
        return fail("That court is closed or reserved at the proposed time.");
      if(rule&&((rule.days.length>0&&!rule.days.includes(day))||local<rule.start||localEnd>rule.end))return fail("That slot is outside the division’s planned hours.");
    }
    for(const n of matches){
      if(n.id===m.id||!n.time||!n.court)continue;
      const otherLength=durationFor(n);
      const unresolvedSameRound=m.stage==="knockout"&&n.stage==="knockout"&&m.round===n.round&&
        (m.a<0||m.b<0||n.a<0||n.b<0);
      const shared=!unresolvedSameRound&&scheduleParticipants(state,m).some(i=>scheduleParticipants(state,n).includes(i));
      const ordered=stage(n)!==stage(m)||m.stage==="knockout"&&m.round!==n.round;
      const nDay=dayOf(n,check.day),sameResource=day===nDay&&sameScheduledCourt(check.plan,m,n);
      if(!ordered&&(!shared||Math.abs(absolute(nDay,0)-absolute(day,0))>1440)&&!sameResource)continue;
      if(!otherLength)return fail("An existing fixture has an unknown slot length, so this change cannot be checked.");
      const ns=absolute(nDay,timeMinutes(n.time)),finished=completedEnd(n),ne=finished??ns+otherLength;
      if(finished!==undefined&&finished<=begin&&(!ordered||stage(m)!==stage(n)&&m.stage==="knockout"||m.stage==="knockout"&&m.round>n.round))continue;
      if(ordered){
        const first=stage(n)!==stage(m)?m.stage!=="knockout":m.round<n.round;
        if(first?end>ns:ne>begin)return fail("Keep pool play and knockout rounds in order. This change overlaps "+(first?"a later":"an earlier")+" "+(n.stage==="knockout"?"knockout round":"pool fixture")+" at "+n.time+". Review the affected rounds before moving it.");
      }
      if(sameResource&&overlaps(begin,end,ns,ne))return fail(m.time+" · "+m.court+" is already booked for another match.");
      if(shared&&overlaps(begin,end,ns,ne,rest))return fail("A pair is already playing or needs more rest at that time.");
    }
    const own=players(state,m);
    for(const peer of check.peers??[])for(const n of peer.state.matches){
      if(!n.court||!n.time)continue;
      const otherDay=dayOf(n,peer.day??check.day);
      const other=players(peer.state,n);
      const common=Math.abs(absolute(otherDay,0)-absolute(day,0))<=1440&&participantOverlap(own,other);
      const court=day===otherDay&&sameScheduledCourt(check.plan,m,n);
      if(!court&&!common)continue;
      const length=courtMinutes(peer.state,n);
      if(!length)return fail("There is a fixture with an unknown slot length in "+peer.name+".");
      const ns=absolute(otherDay,timeMinutes(n.time));
      const finished=completedEnd(n);
      if(finished!==undefined&&finished<=begin)continue;
      if(court&&overlaps(begin,end,ns,ns+length))return fail("This court is occupied by "+peer.name+".");
      if(common&&overlaps(begin,end,ns,ns+length,Math.max(rest,check.plan?.rules.find(r=>r.division===peer.division)?.rest??0)))return fail(unresolvedCrossEntry(own,other)?"Unlinked organiser players need a separate time from Passport matches in "+peer.name+".":"A player has another match or needs more rest in "+peer.name+".");
    }
  }
  const changes: CourtChange[]=state.matches.flatMap(m=>{
    const after=changed.get(m.id);
    return after?[{id:m.id,a:m.a,b:m.b,before:slot(m),after:slot(after)!}]:[];
  });
  return {ok:true as const,matches,changes};
}
