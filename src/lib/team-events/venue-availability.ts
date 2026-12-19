import type {Plan} from "../scheduling/planner.ts";
import {officialBookingIssue,sharedCourtIssue,teamBookings,teamBookingPlayerKeys,bookingParticipantOverlap,type CourtBooking} from "../scheduling/shared-courts.ts";
import {venueMinute} from "../scheduling/court-recommendations.ts";
import type {PrivateRun,TeamCourtAvailability} from "./private-run.ts";

/** Only courts understood by the existing numbered team booking model are eligible. */
export function teamVenueAvailability(run:PrivateRun,plan:Plan,peers:CourtBooking[],timezone:string,officials:ReadonlyMap<string,string>=new Map()):TeamCourtAvailability{
  const base=Date.parse(run.eventDate+"T00:00:00Z");
  const count=run.tournament?.rules?.courtCount??run.rules?.courtCount??run.tournament?.fixtures[0]?.state.rules.courtCount??0;
  const courtIds=new Map(plan.courts.flatMap(c=>{
    const match=/^court ([1-9]\d*)$/i.exec(c.name.trim());
    return match&&Number(match[1])<=count?[[Number(match[1]),c.id] as const]:[];
  }));
  const ids=new Set(courtIds.values());
  const dateByDay=new Map<number,string>();
  const days=plan.days.flatMap(date=>{
    const day=(Date.parse(date+"T00:00:00Z")-base)/86400000;
    const windows=plan.windows.filter(w=>w.date===date&&ids.has(w.court));
    if(!Number.isInteger(day)||day<0||day>30||!windows.length)return [];
    dateByDay.set(day,date);
    return [{day,opening:Math.min(...windows.map(w=>w.start)),closing:Math.max(...windows.map(w=>w.end))}];
  }).sort((a,b)=>a.day-b.day);
  const people=teamBookingPlayerKeys(run);
  const own=teamBookings(run,officials);
  const all=[...own,...peers];
  const dutyPeers=all.filter(b=>b.official);
  const ownById=new Map(own.map(b=>[b.id,b]));
  const finished=all.filter(b=>b.status==="complete"&&b.finishedAt);
  const rest=run.tournament?.rules?.rest??run.rules?.rest??run.tournament?.fixtures[0]?.state.rules.rest??0;
  const readyByLine=new Map<string,ReturnType<typeof venueMinute>>();
  return {days,allows(fixture,line,slot,players){
    const date=dateByDay.get(slot.day),court=courtIds.get(slot.court),end=slot.start+slot.minutes;
    if(!date||!court||!plan.windows.some(w=>w.court===court&&w.date===date&&w.start<=slot.start&&end<=w.end)||
       plan.bookings.some(b=>b.court===court&&b.date===date&&slot.start<b.start+b.minutes&&b.start<end))return false;
    const peopleInLine=players.map(id=>people.get(id));
    if(peopleInLine.some(p=>!p))return false;
    const booking:CourtBooking={id:fixture+"/"+line,division:"teams",date,court:"Court "+slot.court,
      start:slot.start,minutes:slot.minutes,rest,players:peopleInLine.flatMap(p=>p??[]),official:ownById.get(fixture+"/"+line)?.official,status:"scheduled"};
    if(sharedCourtIssue([booking],peers)||officialBookingIssue([booking],booking.official?all:dutyPeers))return false;
    // Compute actual completion/rest once per line, not once for each minute/court tried.
    if(!readyByLine.has(booking.id)){
      const ready=Math.max(0,...finished.flatMap(b=>{
        if(b.division===booking.division&&b.id===booking.id||!(bookingParticipantOverlap(b,booking)||!!booking.official?.person&&b.players.includes(booking.official.person)))return [];
        const time=Date.parse(b.finishedAt!);
        return Number.isFinite(time)?[time+Math.max(b.rest,rest)*60000]:[];
      }));
      readyByLine.set(booking.id,ready?venueMinute(new Date(Math.ceil(ready/60000)*60000).toISOString(),timezone):undefined);
    }
    const ready=readyByLine.get(booking.id);
    return !ready||ready.date<date||ready.date===date&&ready.minute<=slot.start;
  }};
}

