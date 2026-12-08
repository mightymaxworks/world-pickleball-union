import { timeMinutes, type Plan } from "./planner.ts";
import { courtMinutes } from "../tournaments/court-board.ts";
import type { RunState } from "../tournaments/round-robin.ts";
import type { PrivateRun } from "../team-events/private-run.ts";

export type CourtBooking={
  id:string;division:string;date:string;court:string;start:number;minutes?:number;rest:number;
  players:string[];status:"scheduled"|"playing"|"complete";
};
const normalize=(name:string)=>name.trim().toLowerCase().replace(/\s+/g," ");
const numbered=(name:string)=>/^court [1-9]\d*$/.test(normalize(name));
const dayOffset=(date:string,days:number)=>new Date(Date.parse(date+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);

export function divisionBookings(division:string,date:string,state:RunState,players:Map<string,string[]>,plan?:Plan):CourtBooking[]{
  const rest=plan?.rules.find(r=>r.division===division)?.rest??plan?.timing?.rest??0;
  return state.matches.flatMap(m=>m.court&&m.time?[{
    id:m.id,division,date,court:m.court,start:timeMinutes(m.time),minutes:courtMinutes(state,m),rest,
    players:[m.a,m.b].flatMap(i=>players.get(state.pairs[i]?.id)??[]).sort(),
    status:m.outcome?"complete":m.startedAt?"playing":"scheduled",
  }]:[]);
}

export function teamBookings(run:PrivateRun):CourtBooking[]{
  const people=new Map(run.registration.flatMap(team=>team.members.map(p=>[p.id,p.person] as const)));
  return run.tournament?.fixtures.flatMap(({id,state})=>Object.entries(state.courts).map(([slot,s])=>({
    id:id+"/"+slot,division:"teams",date:dayOffset(run.eventDate,s.day),court:"Court "+s.court,
    start:s.start,minutes:s.minutes,rest:state.rules.rest,
    players:[...(state.submitted.a?.[slot]??[]),...(state.submitted.b?.[slot]??[])].flatMap(id=>{
      const person=people.get(id);
      return person?[person]:[];
    }).sort(),
    status:state.scores[slot]?"complete":state.started.includes(slot)?"playing":"scheduled",
  })))??[];
}

export function changedBookings(before:CourtBooking[],after:CourtBooking[]){
  const previous=new Map(before.map(b=>[b.id,b]));
  // Finalising a result frees an active reservation, but a winner newly assigned
  // to a later match must still be checked against its already reserved slot.
  return after.filter(b=>b.status!=="complete"&&JSON.stringify(b)!==JSON.stringify(previous.get(b.id)));
}

export function sharedCourtIssue(changed:CourtBooking[],peers:CourtBooking[]){
  for(const a of changed)for(const b of peers){
    const sameDay=a.date===b.date;
    const court=normalize(a.court)===normalize(b.court);
    const shared=a.players.some(p=>b.players.includes(p));
    if(sameDay&&(!numbered(a.court)||!numbered(b.court)))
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
    if(shared&&overlaps(Math.max(a.rest,b.rest)))return "A player is booked in another division or needs more rest.";
  }
}

export function organiserCourtBoard(bookings:CourtBooking[],streams:PrivateRun["streams"]){
  return bookings.map(({id,division,date,court,start,minutes,status})=>{
    const number=/^court ([1-9]\d*)$/.exec(normalize(court))?.[1];
    return {id,division,date,court,start,minutes,status,...(number&&streams[number]?{stream:streams[number]}:{})};
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.court.localeCompare(b.court)||a.division.localeCompare(b.division)||a.id.localeCompare(b.id));
}
