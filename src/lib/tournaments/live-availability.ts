import { MIN_KNOCKOUT_ENTRANTS, MAX_KNOCKOUT_ENTRANTS } from "./standalone-knockout.ts";
import { liveStartingScores, usesStartingScoreRules } from "../events/starting-score.ts";
import { drawFormats, isSinglesKind, isStandaloneFormat, type Division } from "../events/competition.ts";
import { MIN_POOL_PAIRS, MAX_POOL_PAIRS } from "./live-pools.ts";
import { MIN_PAIRS, MAX_PAIRS } from "./round-robin.ts";

// The desk and its server queries use the same limits. The standalone
// bracket is enabled here only when the caller opts in for managed test events.
export const liveDeskFormats={
  pools:{min:MIN_POOL_PAIRS,max:MAX_POOL_PAIRS,freeOnly:false},
  "round-robin":{min:MIN_PAIRS,max:MAX_PAIRS,freeOnly:true},
} as const;

type Input=Pick<Division,"kind"|"format"|"capacity"|"entry"|"startingScore">;
export type DivisionAvailability={status:"supported"|"rehearsal-only"|"setup-required";reason:string;fix:"draw"|"entries"|null};

export function divisionLiveAvailability(division:Input,settings:{singlesLive?:boolean;fee?:number|null;standalone?:boolean}={}):DivisionAvailability{
  const {kind,format,capacity,entry,startingScore}=division;
  if(kind==="rotational-doubles"||format==="rotational-doubles")return {status:"rehearsal-only",reason:"Rotational doubles uses its own private competition desk. Live scoring is not yet enabled.",fix:null};
  if(kind==="team")return {status:"rehearsal-only",reason:"Team divisions aren’t available in the Live desk yet.",fix:null};
  const knockout=isStandaloneFormat(format)&&settings.standalone===true;
  if(format!=="pools"&&format!=="round-robin"&&!knockout)
    return {status:"rehearsal-only",reason:drawFormats[format]+" can be rehearsed, but can’t run in the Live desk yet.",fix:"draw"};
  if(entry.mode==="ranking"&&!settings.standalone)return {status:"rehearsal-only",reason:"Ranking-gated entry isn’t available in the Live desk yet. Choose Open entry to run this division.",fix:"draw"};
  if(usesStartingScoreRules(startingScore)){
    if(!settings.standalone||kind!=="doubles")return {status:"rehearsal-only",reason:"Starting-score rules can run in approved Open Doubles test events.",fix:"draw"};
    if(!liveStartingScores(startingScore))return {status:"setup-required",reason:"Complete all starting scores and choose a game target of 2 to 97.",fix:"draw"};
  }
  if(isSinglesKind(kind)&&settings.singlesLive===false)return {status:"rehearsal-only",reason:"Live singles isn’t enabled for this event.",fix:null};
  if(isSinglesKind(kind)&&settings.singlesLive===undefined)return {status:"setup-required",reason:"Checking whether Live singles is enabled for this event.",fix:null};
  const rule=knockout?{min:MIN_KNOCKOUT_ENTRANTS,max:MAX_KNOCKOUT_ENTRANTS,freeOnly:true}:liveDeskFormats[format as keyof typeof liveDeskFormats],unit=isSinglesKind(kind)?"players":"pairs";
  if(capacity===null||capacity<rule.min||capacity>rule.max)
    return {status:"setup-required",reason:drawFormats[format]+" needs an entry limit of "+rule.min+" to "+rule.max+" "+unit+" for Live.",fix:"draw"};
  if(rule.freeOnly&&typeof settings.fee==="number"&&settings.fee>0)
    return {status:"setup-required",reason:(knockout?drawFormats[format]:"Live round robin")+" only supports free entry. Use free entry or choose Round Robin + Knockout.",fix:"entries"};
  return {status:"supported",reason:"This format can run in Live once players and courts are ready.",fix:null};
}

