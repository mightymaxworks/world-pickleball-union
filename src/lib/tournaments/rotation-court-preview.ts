import {rotationRunIssue,type RotationRun,type RotationRunRound} from "./rotation-run.ts";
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
const invalid=(reason:string):Extract<Preview,{status:"invalid"}>=>({status:"invalid",reason,applyEligible:false});
const key=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=128&&!isSourceMarker(x)&&!/^\s*$/.test(x);
const courtName=(name:string)=>name.trim().toLowerCase().replace(/\s+/g," ");
const moment=(date:string,start:number)=>Date.parse(date+"T00:00:00Z")/60000+start;

type CourtInput={
  division:string;run:RotationRun;plan:Plan;courtIds:readonly string[];
  roster:readonly RotationSchedulePlayer[];peers:readonly CourtBooking[];
  timezone:string;
};
function prepare(input:CourtInput){
  const {division,run,courtIds,roster,peers,timezone}=input;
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
  return {status:"prepared" as const,plan,rule,timing,identities,existing};
}
type Prepared=Extract<ReturnType<typeof prepare>,{status:"prepared"}>;
function roundBookings(input:CourtInput,context:Prepared,round:RotationRunRound,slots:readonly RotationCourtSlot[]){
  const {division,courtIds}=input,{plan,rule,timing,identities}=context;
  const bookings:CourtBooking[]=[];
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
      bookings.push({id:match.id,division,date:slot.date,court:court.name,courtId:court.id,start:slot.start,
        minutes:timing.minutes,rest:timing.rest,players:[...match.sideA,...match.sideB].flatMap(id=>identities.get(id)!).sort(),status:"scheduled"});
  }
  return {status:"bookings" as const,bookings};
}
function bookingIssue(changed:CourtBooking[],existing:CourtBooking[],timezone:string){
  for(const b of changed){
    const issue=sharedCourtIssue([b],[...existing,...changed.filter(p=>p.id!==b.id)],false);
    if(issue)return issue;
  }
  return officialBookingIssue(changed,[...existing,...changed])??moveRecoveryIssue(changed,existing,timezone);
}
export function previewRotationCourtBookings(input:CourtInput&{slots:readonly RotationCourtSlot[]}):Preview {
  const context=prepare(input);
  if(context.status!=="prepared")return context;
  const {run,slots,timezone}=input;
  const fixtures=run.rounds.flatMap(r=>r.matches);
  if(!Array.isArray(slots)||slots.length!==fixtures.length||new Set(slots.map(s=>s?.fixture)).size!==fixtures.length||
    slots.some(s=>!s||!fixtures.some(f=>f.id===s.fixture)))return invalid("Choose one court time for every rotation match.");
  const bookings:CourtBooking[]=[];
  let priorEnd=-Infinity;
  for(const round of run.rounds){
    const result=roundBookings(input,context,round,slots);
    if(result.status!=="bookings")return result;
    const first=Math.min(...result.bookings.map(b=>moment(b.date,b.start)));
    const last=Math.max(...result.bookings.map(b=>moment(b.date,b.start+b.minutes!)));
    if(first<priorEnd)return invalid("Finish the previous rotation round before starting the next.");
    priorEnd=last;bookings.push(...result.bookings);
  }
  const issue=bookingIssue(bookings,context.existing,timezone);
  if(issue)return invalid(issue);
  return {status:"ready",bookings,runRevision:run.revision,applyEligible:false};
}
// Earliest simultaneous round on the organiser-selected physical courts.
// This is a recommendation, not proof of global feasibility, and never
// changes any court, fixture or saved event. Bound work for large events.
type Recommendation=Preview|{status:"search-exhausted";reason:string;applyEligible:false};
export function recommendRotationCourtBookings(input:CourtInput):Recommendation{
  const context=prepare(input);
  if(context.status!=="prepared")return context;
  const {plan,rule,timing,existing}=context,{run,timezone}=input;
  if(plan.placements.length)return invalid("Other draft match placements need to be reconciled before suggesting rotation courts.");
  let priorEnd=-Infinity,work=0;
  const bookings:CourtBooking[]=[],slots:RotationCourtSlot[]=[];
  const days=plan.days.filter(d=>!rule?.days.length||rule.days.includes(d));
  for(const round of run.rounds){
    let found=false,lastIssue="No common open court time was found.";
    outer:for(const date of days){
      const windows=round.matches.map(m=>plan.windows.find(w=>w.date===date&&w.court===input.courtIds[m.court-1]));
      if(windows.some(w=>!w))continue;
      const start=Math.max(rule?.start??0,...windows.map(w=>w!.start),priorEnd-moment(date,0));
      const end=Math.min(rule?.end??1440,...windows.map(w=>w!.end))-timing.minutes;
      for(let minute=Math.max(0,start);minute<=end;minute++){
        work+=Math.max(1,round.matches.length*(existing.length+bookings.length+round.matches.length));
        if(work>2_000_000)return {status:"search-exhausted",reason:"The automatic search reached its safe limit. Choose a smaller court window or review the schedule manually.",applyEligible:false};
        const candidate=round.matches.map(m=>({fixture:m.id,date,start:minute}));
        const result=roundBookings(input,context,round,candidate);
        if(result.status!=="bookings"){lastIssue=result.reason;continue;}
        const issue=bookingIssue(result.bookings,[...existing,...bookings],timezone);
        if(issue){lastIssue=issue;continue;}
        slots.push(...candidate);bookings.push(...result.bookings);priorEnd=moment(date,minute+timing.minutes);found=true;break outer;
      }
    }
    if(!found)return {status:"search-exhausted",reason:"Round "+round.number+" could not be scheduled on the selected courts. "+lastIssue+" Try other courts or dates.",applyEligible:false};
  }
  // Revalidate the entire result through the same final preview contract.
  return previewRotationCourtBookings({...input,slots});
}
