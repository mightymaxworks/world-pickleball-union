import {rotationRunIssue,type RotationRun} from "./rotation-run.ts";
import {parseScheduleBook,type Plan} from "../scheduling/planner.ts";
import {externalBookingPlayerKeys,isSourceMarker,passportSource} from "../scheduling/participant-overlap.ts";
import {sharedCourtIssue,officialBookingIssue,moveRecoveryIssue,type CourtBooking} from "../scheduling/shared-courts.ts";

// Server-only adapter contract. The future authorised service must load the
// roster, plan and every peer booking from authoritative scoped state in one
// revisioned snapshot. A browser must never supply person keys or peer data.
export type RotationSchedulePlayer={id:string;source:"passport";person:string}|
  {id:string;source:"organiser";key:string;person?:string};
export type RotationCourtSlot={fixture:string;date:string;start:number};
type Preview={status:"ready";bookings:CourtBooking[];runRevision:number;applyEligible:false}|
  {status:"invalid";reason:string;applyEligible:false};
const invalid=(reason:string):Preview=>({status:"invalid",reason,applyEligible:false});
const key=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=128&&!isSourceMarker(x)&&!/^\s*$/.test(x);
const courtName=(name:string)=>name.trim().toLowerCase().replace(/\s+/g," ");
const moment=(date:string,start:number)=>Date.parse(date+"T00:00:00Z")/60000+start;

export function previewRotationCourtBookings(input:{
  division:string;run:RotationRun;plan:Plan;courtIds:readonly string[];
  roster:readonly RotationSchedulePlayer[];slots:readonly RotationCourtSlot[];peers:readonly CourtBooking[];
  timezone:string;
}):Preview {
  const {division,run,courtIds,roster,slots,peers,timezone}=input;
  if(!key(division)||rotationRunIssue(run))return invalid("The rotation draft is invalid.");
  if(run.rounds.some(r=>r.matches.some(m=>m.status!=="planned")))return invalid("Only an unstarted rotation can use this preview.");
  const book=parseScheduleBook({plans:[input.plan]});
  if(!book)return invalid("Review the saved event court plan.");
  const plan=book.plans[0];
  try{new Intl.DateTimeFormat("en",{timeZone:timezone});}catch{return invalid("Choose a valid event time zone.");}
  if(!Array.isArray(courtIds)||courtIds.length!==run.courts||new Set(courtIds).size!==courtIds.length||
    courtIds.some(id=>!plan.courts.some(c=>c.id===id)))return invalid("Choose the courts from this event's court plan.");
  const rule=plan.rules.find(r=>r.division===division),timing=rule??plan.timing;
  if(!timing)return invalid("Set the match duration and rest time on the court plan.");
  if(!Array.isArray(roster)||roster.length!==run.players.length)return invalid("The roster changed. Review it before planning courts.");
  const identities=new Map<string,string[]>(),stable=new Set<string>();
  for(const player of roster){
    if(!player||!run.players.includes(player.id)||identities.has(player.id)||
       (player.source!=="passport"&&player.source!=="organiser"))return invalid("The roster has an unknown or duplicate player.");
    if(player.source==="passport"&&!key(player.person)||player.source==="organiser"&&
      (!key(player.key)||(player.person!==undefined&&!key(player.person))))return invalid("A player does not have a valid saved identity.");
    const keys=player.source==="passport"?[player.person,passportSource]:externalBookingPlayerKeys(player.key,player.person);
    const ownKeys=[...new Set(keys.filter(k=>!isSourceMarker(k)))];
    if(ownKeys.some(k=>stable.has(k)))return invalid("One person appears more than once in this rotation.");
    ownKeys.forEach(k=>stable.add(k));identities.set(player.id,keys);
  }
  const fixtures=run.rounds.flatMap(r=>r.matches);
  if(!Array.isArray(slots)||slots.length!==fixtures.length||new Set(slots.map(s=>s?.fixture)).size!==fixtures.length||
    slots.some(s=>!s||!fixtures.some(f=>f.id===s.fixture)))return invalid("Choose one court time for every rotation match.");
  if(!Array.isArray(peers)||peers.some(p=>p.division===division))return invalid("This division already has court bookings. Reload the event.");
  // Old team bookings can have only numbered names. Resolve each legacy
  // label against the actual saved venue; never guess a different court.
  const existing:CourtBooking[]=[];
  for(const peer of peers){
    if(!peer||!Array.isArray(peer.players)||!peer.court||!Number.isFinite(moment(peer.date,peer.start)))return invalid("An existing booking needs review.");
    const court=peer.courtId?plan.courts.find(c=>c.id===peer.courtId):plan.courts.find(c=>courtName(c.name)===courtName(peer.court));
    if(!court)return invalid("An existing booking cannot be linked to the event court plan.");
    existing.push({...peer,court:court.name,courtId:court.id});
  }
  const bookings:CourtBooking[]=[];
  let priorEnd=-Infinity;
  for(const round of run.rounds){
    let first=Infinity,last=-Infinity;
    for(const match of round.matches){
      const slot=slots.find(s=>s.fixture===match.id)!;
      const court=plan.courts.find(c=>c.id===courtIds[match.court-1])!;
      const end=slot.start+timing.minutes;
      if(!plan.days.includes(slot.date)||!Number.isInteger(slot.start)||slot.start<0||end>1440||
         !plan.windows.some(w=>w.date===slot.date&&w.court===court.id&&w.start<=slot.start&&end<=w.end)||
         rule&&((rule.days.length&&!rule.days.includes(slot.date))||slot.start<rule.start||end>rule.end))
        return invalid("A rotation match is outside the venue or division's available times.");
      if(plan.bookings.some(b=>b.date===slot.date&&b.court===court.id&&slot.start<b.start+b.minutes&&b.start<end))
        return invalid("A rotation match conflicts with a reserved court activity.");
      first=Math.min(first,moment(slot.date,slot.start));last=Math.max(last,moment(slot.date,end));
      bookings.push({id:match.id,division,date:slot.date,court:court.name,courtId:court.id,start:slot.start,
        minutes:timing.minutes,rest:timing.rest,players:[...match.sideA,...match.sideB].flatMap(id=>identities.get(id)!).sort(),status:"scheduled"});
    }
    if(first<priorEnd)return invalid("Finish the previous rotation round before starting the next.");
    priorEnd=last;
  }
  // Reuse the exact shared court, cross-entry, rest and referee rules rather
  // than repeating them in the rotational doubles engine.
  for(const b of bookings){
    const issue=sharedCourtIssue([b],[...existing,...bookings.filter(p=>p.id!==b.id)],false);
    if(issue)return invalid(issue);
  }
  const issue=officialBookingIssue(bookings,[...existing,...bookings])??moveRecoveryIssue(bookings,existing,timezone);
  if(issue)return invalid(issue);
  return {status:"ready",bookings,runRevision:run.revision,applyEligible:false};
}
