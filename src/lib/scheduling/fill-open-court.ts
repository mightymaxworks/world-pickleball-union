import {isSourceMarker,participantOverlap} from "./participant-overlap.ts";
import {moveRecoveryIssue,sharedCourtIssue,type CourtBooking} from "./shared-courts.ts";
import {sameScheduledCourt} from "../tournaments/court-board.ts";

export type FillMatch=CourtBooking & {
  label:string; publishedStart:number; lineupSize:number; fixed?:boolean;
};
export type CourtGap={date:string;court:string;courtId:string;from:number;until:number};
export type FillBoard={gap:CourtGap;now:number;lookahead:number;buffer:number;timezone:string;matches:FillMatch[]};
export type EarlyOffer={key:string;match:FillMatch;start:number;end:number;minutesEarlier:number;gap:CourtGap};
export type EarlyReadiness={offer:string;player:string};
const same=(a:CourtBooking,b:CourtBooking)=>a.division===b.division&&a.id===b.id;

export function findEarlyOffers(board:FillBoard){
  const {gap,now,lookahead,buffer,matches}=board;
  const options:EarlyOffer[]=[],skipped:{id:string;label:string;reason:string}[]=[];
  if(![gap.from,gap.until,now,lookahead,buffer].every(Number.isInteger)||gap.from<0||gap.until>1440||gap.until<=gap.from||now<0||now>=1440||lookahead<=0||buffer<0)
    return {options,skipped};
  const skip=(match:FillMatch,reason:string)=>skipped.push({id:match.id,label:match.label,reason});
  for(const match of matches){
    if(match.status!=="scheduled"||match.date!==gap.date)continue;
    if(match.fixed||match.start!==match.publishedStart){skip(match,"This booking is fixed or was already moved.");continue;}
    if(!Number.isInteger(match.publishedStart)||match.publishedStart>=1440||match.publishedStart<=now||match.publishedStart>now+lookahead){skip(match,"Outside the early-start window. Published time stays.");continue;}
    const people=match.players.filter(id=>!isSourceMarker(id));
    if(match.lineupSize<2||people.some(id=>!id)||match.players.length!==people.length||new Set(people).size!==match.lineupSize||people.length!==match.lineupSize||!match.minutes||!Number.isInteger(match.minutes)||match.minutes<=0){
      skip(match,"The full lineup or match length is not confirmed.");continue;
    }
    const peers=matches.filter(other=>!same(match,other));
    const candidates=peers.filter(other=>other.date===gap.date&&
      (sameScheduledCourt(undefined,{...match,court:gap.court,courtId:gap.courtId},other)||participantOverlap(match.players,other.players)));
    if(candidates.some(other=>other.status==="playing")){
      skip(match,"The court or a player is still in play.");continue;
    }
    if(peers.some(other=>other.status==="complete"&&participantOverlap(match.players,other.players)&&
      (!other.finishedAt||!Number.isFinite(Date.parse(other.finishedAt))))){
      skip(match,"A player's previous finish time is not confirmed.");continue;
    }
    let reason="There isn't enough court time, including the turnover buffer.";
    for(let start=Math.max(now,gap.from);start+match.minutes+buffer<=gap.until&&start<match.publishedStart;start++){
      const target={...match,start,court:gap.court,courtId:gap.courtId};
      const rest=moveRecoveryIssue([target],peers,board.timezone);
      if(rest){reason=rest;continue;}
      const clash=sharedCourtIssue([target],peers.filter(other=>other.status==="scheduled"),false);
      if(clash){reason=clash;continue;}
      // Also keep the turnover buffer clear of other fixtures if the rehearsal changed.
      const turnover=sharedCourtIssue([{...target,minutes:match.minutes+buffer}],
        peers.filter(other=>other.date===gap.date&&other.status==="scheduled"&&sameScheduledCourt(undefined,target,other))
          .map(other=>({...other,players:[]})),false);
      if(turnover){reason=turnover;continue;}
      options.push({key:JSON.stringify([match.division,match.id,gap.date,gap.courtId,gap.from,gap.until,match.courtId??match.court,match.start,match.publishedStart,start,match.minutes,match.players.slice().sort()]),
        match,start,end:start+match.minutes,minutesEarlier:match.publishedStart-start,gap});
      break;
    }
    if(!options.some(o=>same(o.match,match)))skip(match,reason);
  }
  return {options:options.sort((a,b)=>a.match.publishedStart-b.match.publishedStart||a.start-b.start||a.key.localeCompare(b.key)),skipped};
}

export function missingReadiness(offer:EarlyOffer,readiness:EarlyReadiness[]){
  return offer.match.players.filter(player=>!readiness.some(r=>r.offer===offer.key&&r.player===player));
}

/** Recheck the same offer against the current board. Never writes, starts or scores a fixture. */
export function confirmEarlyOffer(board:FillBoard,key:string,readiness:EarlyReadiness[]){
  const offer=findEarlyOffers(board).options.find(option=>option.key===key);
  if(!offer)return {error:"That offer is no longer available. Check the court again."} as const;
  if(missingReadiness(offer,readiness).length)return {error:"Confirm that every player is ready for this start time and court."} as const;
  const next=board.matches.map(match=>same(match,offer.match)?{...match,start:offer.start,court:offer.gap.court,courtId:offer.gap.courtId}:match);
  return {board:{...board,matches:next},offer} as const;
}
