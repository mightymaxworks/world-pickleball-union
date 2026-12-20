import { sameScheduledCourt } from "../tournaments/court-board.ts";
import { isSourceMarker } from "./participant-overlap.ts";
import { venueMinute } from "./court-recommendations.ts";
import { officialRoleOverlap,type CourtBooking } from "./shared-courts.ts";

export type AttentionConflict="court-conflict"|"player-conflict"|"rest-conflict"|"referee-conflict";
export const attentionBookingKey=(division:string,id:string)=>JSON.stringify([division,id]);
const key=(b:CourtBooking)=>attentionBookingKey(b.division,b.id);
const assigned=(a:CourtBooking,b:CourtBooking)=>!!a.official?.person&&b.players.includes(a.official.person);
const sharedPlayer=(a:CourtBooking,b:CourtBooking)=>a.players.some(id=>!isSourceMarker(id)&&b.players.includes(id));
const checkable=(b:CourtBooking)=>/^\d{4}-\d{2}-\d{2}$/.test(b.date)&&Number.isFinite(Date.parse(b.date))&&
  Number.isInteger(b.start)&&b.start>=0&&Number.isInteger(b.minutes)&&b.minutes!>0&&b.start+b.minutes!<=1440;

export function attentionConflicts(bookings:readonly CourtBooking[],timezone:string){
  const found=new Map<string,AttentionConflict>();
  const rank:Record<AttentionConflict,number>={"referee-conflict":0,"player-conflict":1,"rest-conflict":2,"court-conflict":3};
  const mark=(b:CourtBooking,c:AttentionConflict)=>{const id=key(b),prior=found.get(id);if(!prior||rank[c]<rank[prior])found.set(id,c);};
  // Do not assert whole-event coverage after an oversized or malformed snapshot.
  if(bookings.length>2000)return {found,limited:true};
  const live=bookings.filter(b=>b.status!=="complete"&&checkable(b));
  const finished=bookings.flatMap(b=>{
    if(b.status!=="complete"||!b.finishedAt)return [];
    const ts=Date.parse(b.finishedAt);
    const at=Number.isFinite(ts)?venueMinute(new Date(Math.ceil(ts/60000)*60000).toISOString(),timezone):undefined;
    return at?[{b,at}]:[];
  });
  for(const [i,a] of live.entries()){
    if(assigned(a,a))mark(a,"referee-conflict");
    for(let j=i+1;j<live.length;j++){
      const b=live[j];if(key(a)===key(b))continue;
      const offset=(Date.parse(b.date)-Date.parse(a.date))/60000;
      if(Math.abs(offset)>1440)continue;
      // Never substitute planned time/ETA for the real end of an active match.
      if(a.status!==b.status)continue;
      const liveNow=a.status==="playing";
      if(liveNow&&offset!==0)continue;
      const knownCourt=!!a.courtId&&!!b.courtId||
        (a.division==="teams"||b.division==="teams")&&[a.court,b.court].every(name=>/^court [1-9]\d*$/i.test(name));
      const sameCourt=offset===0&&knownCourt&&sameScheduledCourt(undefined,a,b);
      const samePlayer=sharedPlayer(a,b);
      const official=officialRoleOverlap(a,b);
      const rest=Math.max(a.rest,b.rest);
      const bStart=b.start+offset;
      const hits=(gap:number)=>liveNow||a.start<bStart+b.minutes!+gap&&bStart<a.start+a.minutes!+gap;
      const why=official&&hits(assigned(a,b)||assigned(b,a)?rest:0)?"referee-conflict":
        samePlayer&&hits(0)?"player-conflict":samePlayer&&hits(rest)?"rest-conflict":
        sameCourt&&hits(0)?"court-conflict":undefined;
      if(why){mark(a,why);mark(b,why);}
    }
    if(a.status!=="scheduled")continue;
    for(const {b,at} of finished){
      if(key(a)===key(b))continue;
      const offset=(Date.parse(at.date)-Date.parse(a.date))/60000;
      if(Math.abs(offset)>1440)continue;
      // A recently completed match may still impose a rest interval.
      if(a.start>=offset+at.minute+Math.max(a.rest,b.rest))continue;
      if(sharedPlayer(a,b)||assigned(a,b))mark(a,"rest-conflict");
    }
  }
  return {found,limited:live.length!==bookings.filter(b=>b.status!=="complete").length};
}
