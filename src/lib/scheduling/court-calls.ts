import {bookingParticipantOverlap,officialRoleOverlap,startRecoveryIssue,type CourtBooking} from "./shared-courts.ts";
import {isSourceMarker,unknownImported} from "./participant-overlap.ts";
import {sameScheduledCourt} from "../tournaments/court-board.ts";
import {timeText,type Plan} from "./planner.ts";
import {matchSearchText,publishedMatchCode} from "../tournaments/published-match-link.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";
import {publicCourtName} from "../waypoint/public-messages.ts";

export type CallBooking=CourtBooking & {code?:string;ready:boolean};
export type PublishedCall={code:string;date:string;time:string;court:string;status:CourtBooking["status"]};
export type CallRow={key:string;code:string;court:string;time:string;date:string};
export type CallReason="not-ready"|"not-published"|"not-due"|"court-unavailable"|"conflict"|"finish-unknown"|"earlier-match";
export type CallReview={ready:CallRow[];waiting:Record<CallReason,number>};
export type CallBoard={bookings:CallBooking[];published:PublishedCall[];plan:Plan;now:string;day:string;minute:number};
const isSame=(a:CourtBooking,b:CourtBooking)=>a.division===b.division&&a.id===b.id;
const related=(a:CourtBooking,b:CourtBooking)=>sameScheduledCourt(undefined,a,b)||bookingParticipantOverlap(a,b)||officialRoleOverlap(a,b);
const validMinute=(minute:number)=>Number.isInteger(minute)&&minute>=0&&minute<1440;
const hasIdentity=(b:CallBooking)=>new Set(b.players.filter(id=>!isSourceMarker(id))).size>=2&&!b.players.includes(unknownImported);
const exactPublication=(b:CallBooking,rows:PublishedCall[])=>{
  const code=publishedMatchCode(b.code);
  if(!code)return;
  const matches=rows.filter(r=>matchSearchText(r.code)===matchSearchText(code));
  const row=matches.length===1?matches[0]:undefined;
  return row?.status==="scheduled"&&row.date===b.date&&row.time===timeText(b.start)&&row.court===publicCourtName("en",b.court)?row:undefined;
};
export function emptyCallReview():CallReview{return {ready:[],waiting:{"not-ready":0,"not-published":0,"not-due":0,"court-unavailable":0,conflict:0,"finish-unknown":0,"earlier-match":0}};}

/** Read only. A call is not a match start. Never expose the private booking IDs,
 * roster keys, official identity, or unconfirmed participant labels. */
export function reviewCourtCalls(board:CallBoard):CallReview{
  const result=emptyCallReview();
  if(!validMinute(board.minute)||!Number.isFinite(Date.parse(board.now)))return result;
  const {bookings,plan,day,minute,now,published}=board;
  const blocked=(reason:CallReason)=>{result.waiting[reason]++;};
  const counts=new Map<string,number>();
  for(const b of bookings)if(b.code){const key=matchSearchText(b.code);counts.set(key,(counts.get(key)??0)+1);}
  const ordered=bookings.filter(b=>b.status==="scheduled"&&b.date===day).sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id));
  for(const b of ordered){
    if(!b.ready||!hasIdentity(b)){blocked("not-ready");continue;}
    const row=exactPublication(b,published);
    if(!row||counts.get(matchSearchText(row.code))!==1){blocked("not-published");continue;}
    if(!validMinute(b.start)||b.start>minute){blocked("not-due");continue;}
    const minutes=b.minutes;
    const court=plan.courts.find(c=>c.id===b.courtId&&c.name===b.court);
    const window=plan.windows.find(w=>w.court===court?.id&&w.date===day);
    const rule=plan.rules.find(r=>r.division===b.division);
    if(!court||!window||!minutes||!Number.isInteger(minutes)||minutes<=0||
      b.start<window.start||minute<window.start||minute+minutes>window.end||
      rule&&((rule.days.length&&!rule.days.includes(day))||b.start<rule.start||minute+minutes>rule.end)||
      plan.bookings.some(r=>r.date===day&&r.court===court.id&&minute<r.start+r.minutes&&r.start<minute+minutes)){
      blocked("court-unavailable");continue;
    }
    const peers=bookings.filter(other=>!isSame(b,other));
    if(peers.some(other=>other.status==="complete"&&
      (bookingParticipantOverlap(b,other)||officialRoleOverlap(b,other))&&Math.max(b.rest,other.rest)>0&&
      (!other.finishedAt||!Number.isFinite(Date.parse(other.finishedAt))))){
      blocked("finish-unknown");continue;
    }
    if(startRecoveryIssue(b,peers,now)||peers.some(other=>other.status==="complete"&&officialRoleOverlap(b,other)&&
      Date.parse(other.finishedAt??"")+Math.max(b.rest,other.rest)*60000>Date.parse(now))){blocked("conflict");continue;}
    // Do not call a later fixture past an unresolved earlier court/player/referee
    // booking. Equal-time conflicts are blocked on both sides, not tie-broken.
    if(peers.some(other=>other.status==="scheduled"&&other.date<=day&&
      (other.date<day||other.start<=b.start)&&related(b,other))){
      blocked("earlier-match");continue;
    }
    // Check overlapping slots against the actual call time (not the old plan).
    if(peers.some(other=>other.status==="scheduled"&&other.date===day&&other.start>b.start&&
      related(b,other)&&(!other.minutes||!validMinute(other.start)||
      minute+minutes+(bookingParticipantOverlap(b,other)||officialRoleOverlap(b,other)?Math.max(b.rest,other.rest):0)>other.start))){
      blocked("conflict");continue;
    }
    result.ready.push({key:JSON.stringify([row.code,row.date,row.court,row.time]),code:row.code,court:row.court,time:row.time,date:row.date});
  }
  return result;
}
export type CallVoice="en"|"zh-Hans"|"both";
export function announcementText(row:CallRow,locale:WaypointLocale,rehearsal:boolean){
  // Spell the published reference, never use a player name.
  const code=row.code.replace(/[^A-Za-z0-9]/g," ").split("").filter(c=>c!==" ").join(" ");
  const court=publicCourtName(locale,row.court);
  return locale==="zh-Hans"?
    (rehearsal?"演练通知。":"比赛通知。")+"比赛编号 "+code+"，请参赛球员前往 "+court+"。":
    (rehearsal?"Rehearsal announcement. ":"Match announcement. ")+"Match "+code+". Players, please report to "+court+".";
}
export function callVoices(voice:CallVoice):WaypointLocale[]{return voice==="both"?["en","zh-Hans"]:[voice];}
export type CallReceipt={key:string;status:"spoken"|"visual-only"|"interrupted"};
export function nextCourtCall(ready:readonly CallRow[],receipts:readonly CallReceipt[]){return ready.find(row=>!receipts.some(receipt=>receipt.key===row.key));}
