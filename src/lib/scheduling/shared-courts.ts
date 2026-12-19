import { scheduleParticipants } from "../tournaments/live-pools.ts";
import { bookingParticipantOverlap,unresolvedCrossEntry,passportSource,unknownImported } from "./participant-overlap.ts";
import { timeMinutes, type Plan } from "./planner.ts";
import { courtMinutes, resolveCourt, sameScheduledCourt } from "../tournaments/court-board.ts";
import {matchInPlay,type RunState} from "../tournaments/round-robin.ts";
import type { PrivateRun } from "../team-events/private-run.ts";

export type CourtBooking={
  id:string;division:string;date:string;court:string;courtId?:string;start:number;minutes?:number;rest:number;
  players:string[];official?:{account:string;person?:string};finishedAt?:string;status:"scheduled"|"playing"|"complete";
};
const normalize=(name:string)=>name.trim().toLowerCase().replace(/\s+/g," ");
const numbered=(name:string)=>/^court [1-9]\d*$/.test(normalize(name));
const dayOffset=(date:string,days:number)=>new Date(Date.parse(date+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);

const officialBooking=(account:string|undefined,people:ReadonlyMap<string,string>)=>account?{account,person:people.get(account)}:undefined;
export function divisionBookings(division:string,date:string,state:RunState,players:Map<string,string[]>,plan?:Plan,officials:ReadonlyMap<string,string>=new Map()):CourtBooking[]{
  const rest=plan?.rules.find(r=>r.division===division)?.rest??plan?.timing?.rest??0;
  return state.matches.flatMap(m=>m.court&&m.time?[{
    id:m.id,division,date:m.date??date,court:resolveCourt(plan,m)?.name??m.court,courtId:m.courtId??resolveCourt(plan,m)?.id,start:timeMinutes(m.time),minutes:courtMinutes(state,m),rest,
    players:scheduleParticipants(state,m).flatMap(i=>players.get(state.pairs[i]?.id)??[]).sort(),
    official:officialBooking(m.official?.account,officials),
    finishedAt:m.finishedAt,status:m.outcome||m.finishedAt?"complete":matchInPlay(m)?"playing":"scheduled",
  }]:[]);
}

/** A roster number is local to this team field; only the stored person key
 * can be compared to an individual event entry. Unlinked guests carry uncertainty. */
export function teamBookingPlayerKeys(run:PrivateRun){
  return new Map(run.registration.flatMap(team=>team.members.map(p=>[p.id,
    [p.person,p.manual||p.person.startsWith("guest:")?unknownImported:passportSource]] as const)));
}
export {bookingParticipantOverlap} from "./participant-overlap.ts";
export function teamBookings(run:PrivateRun,officials:ReadonlyMap<string,string>=new Map()):CourtBooking[]{
  const people=teamBookingPlayerKeys(run);
  return run.tournament?.fixtures.flatMap(({id,state})=>Object.entries(state.courts).map(([slot,s])=>({
    id:id+"/"+slot,division:"teams",date:dayOffset(run.eventDate,s.day),court:"Court "+s.court,
    start:s.start,minutes:s.minutes,rest:state.rules.rest,
    players:[...(state.submitted.a?.[slot]??[]),...(state.submitted.b?.[slot]??[])].flatMap(id=>{
      const person=people.get(id);
      return person??[unknownImported];
    }).sort(),
    official:officialBooking(state.officiating?.[slot]?.assigned?.account,officials),
    finishedAt:state.finishedAt?.[slot],status:state.scores[slot]||state.finishedAt?.[slot]?"complete":state.started.includes(slot)?"playing":"scheduled",
  })))??[];
}

export function changedBookings(before:CourtBooking[],after:CourtBooking[]){
  const previous=new Map(before.map(b=>[b.id,b]));
  // Finalising a result frees an active reservation, but a winner newly assigned
  // to a later match must still be checked against its already reserved slot.
  return after.filter(b=>b.status!=="complete"&&JSON.stringify(b)!==JSON.stringify(previous.get(b.id)));
}

export function sharedCourtIssue(changed:CourtBooking[],peers:CourtBooking[],requireNumbered=true){
  for(const a of changed)for(const b of peers){
    const sameDay=a.date===b.date;
    const court=sameScheduledCourt(undefined,a,b);
    const shared=bookingParticipantOverlap(a,b);
    if(requireNumbered&&sameDay&&(!numbered(a.court)||!numbered(b.court)))
      return "Shared court scheduling needs numbered court names (such as Court 1) across divisions.";
    const playing=sameDay&&a.status==="playing"&&b.status==="playing";
    if(playing&&court)return a.court+" already has a match in play.";
    if(playing&&shared)return "A player is already in play in another division.";
    if(!shared&&!(sameDay&&court))continue;
    const offset=(Date.parse(b.date)-Date.parse(a.date))/60000;
    if(Math.abs(offset)>1440)continue;
    if(!a.minutes||!b.minutes||!Number.isFinite(a.start)||!Number.isFinite(b.start))
      return "An existing booking has no reliable time or slot length. Update it before sharing courts.";
    const bStart=b.start+offset;
    const overlaps=(rest:number)=>a.start<bStart+b.minutes!+rest&&bStart<a.start+a.minutes!+rest;
    if(sameDay&&court&&overlaps(0))return a.court+" is already booked by another division.";
    if(shared&&overlaps(Math.max(a.rest,b.rest)))return unresolvedCrossEntry(a.players,b.players)?"Unlinked organiser players need a separate time from Passport matches.":"A player is booked in another division or needs more rest.";
  }
}

const sameBooking=(a:CourtBooking,b:CourtBooking)=>a.id===b.id&&a.division===b.division;

const assignedPlayer=(official:CourtBooking["official"],players:readonly string[])=>!!official?.person&&players.includes(official.person);
const sameOfficial=(a:CourtBooking["official"],b:CourtBooking["official"])=>!!a&&!!b&&(a.account===b.account||!!a.person&&a.person===b.person);
export function officialRoleOverlap(a:CourtBooking,b:CourtBooking){
  return assignedPlayer(a.official,b.players)||assignedPlayer(b.official,a.players)||sameOfficial(a.official,b.official);
}
/** Separate duty validation: no need to recreate ordinary player/court rules. */
export function officialBookingIssue(changed:CourtBooking[],all:CourtBooking[]){
  for(const a of changed){
    if(a.status==="complete")continue;
    if(assignedPlayer(a.official,a.players))return "Choose a referee who is not playing in this match.";
    for(const b of all){
      if(sameBooking(a,b)||b.status==="complete"||!officialRoleOverlap(a,b))continue;
      if(a.status==="playing"&&b.status==="playing")return "A referee is already playing or officiating another match.";
      const offset=(Date.parse(b.date)-Date.parse(a.date))/60000;
      if(Math.abs(offset)>1440)continue;
      if(!a.minutes||!b.minutes||!Number.isFinite(a.start)||!Number.isFinite(b.start))
        return "A referee’s other booking has no reliable time or slot length.";
      // A player needs the configured recovery gap around a match and a duty;
      // back-to-back officiating is permitted when slots do not overlap.
      const rest=assignedPlayer(a.official,b.players)||assignedPlayer(b.official,a.players)?Math.max(a.rest,b.rest):0;
      const start=b.start+offset;
      if(a.start<start+b.minutes+rest&&start<a.start+a.minutes+rest)
        return "A referee is already booked to play or officiate at this time. Choose another referee or move the match.";
    }
  }
}

export function startRecoveryIssue(target:CourtBooking,bookings:CourtBooking[],now:string){
  if(assignedPlayer(target.official,target.players))return "Choose a referee who is not playing in this match.";
  for(const other of bookings){
    if(sameBooking(target,other))continue;
    const common=bookingParticipantOverlap(other,target);
    if(other.status==="playing"){
      if(sameScheduledCourt(undefined,other,target))return target.court+" already has a match in play.";
      if(common)return "A player is already in play in another match.";
      if(officialRoleOverlap(target,other))return "A referee is already playing or officiating another match.";
    }
  }
  const ready=restReadyAt(target,bookings);
  if(ready>Date.parse(now))return "A player needs more rest after their last match. Earliest start: "+new Date(ready).toISOString()+".";
}
function restReadyAt(target:CourtBooking,bookings:CourtBooking[]){
  return Math.max(0,...bookings.flatMap(b=>{
    if(sameBooking(target,b)||b.status!=="complete"||!b.finishedAt||!(bookingParticipantOverlap(b,target)||assignedPlayer(target.official,b.players)))return [];
    const time=Date.parse(b.finishedAt);
    return Number.isFinite(time)?[time+Math.max(b.rest,target.rest)*60000]:[];
  }));
}
export function moveRecoveryIssue(changed:CourtBooking[],bookings:CourtBooking[],timezone:string){
  const local=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  for(const target of changed){
    if(target.status!=="scheduled")continue;
    const ready=restReadyAt(target,bookings);
    if(!ready)continue;
    // Round up so a start at 10:15 does not appear valid when rest ends at 10:15:30.
    const parts=Object.fromEntries(local.formatToParts(Math.ceil(ready/60000)*60000).map(({type,value})=>[type,value]));
    const day=parts.year+"-"+parts.month+"-"+parts.day;
    if(day>target.date||day===target.date&&Number(parts.hour)*60+Number(parts.minute)>target.start)
      return "This move would shorten a player’s rest after their last match.";
  }
}

export function organiserCourtBoard(bookings:CourtBooking[],streams:PrivateRun["streams"]){
  return bookings.map(({id,division,date,court,start,minutes,status,finishedAt})=>{
    const number=/^court ([1-9]\d*)$/.exec(normalize(court))?.[1];
    return {id,division,date,court,start,minutes,status,...(finishedAt?{finishedAt}:{}),...(number&&streams[number]?{stream:streams[number]}:{})};
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.court.localeCompare(b.court)||a.division.localeCompare(b.division)||a.id.localeCompare(b.id));
}

