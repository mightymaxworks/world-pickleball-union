import { bracketSize, knockoutSeedOrder, openingByes } from "../rehearsal/pool-draw.ts";
import type { Entrant } from "./entrant.ts";
import type { LiveKnockout } from "./live-pools.ts";

export const MIN_KNOCKOUT_ENTRANTS=2;
export const MAX_KNOCKOUT_ENTRANTS=64;

export function createStandaloneKnockout(entries:readonly Entrant[],seedOrder:unknown):LiveKnockout|null{
  if(entries.length<MIN_KNOCKOUT_ENTRANTS||entries.length>MAX_KNOCKOUT_ENTRANTS||!Array.isArray(seedOrder)||
    seedOrder.length!==entries.length||new Set(seedOrder).size!==entries.length)return null;
  const indices=new Map(entries.map((entry,index)=>[entry.id,index]));
  if(!seedOrder.every(id=>typeof id==="string"&&indices.has(id)))return null;
  const ranks=seedOrder.map((_,i)=>"seed-"+(i+1));
  const size=bracketSize(entries.length);
  const positions=size===4?[1,4,3,2]:knockoutSeedOrder(size);
  const seats=positions.map(rank=>ranks[rank-1]??null);
  const seedRanks=Object.fromEntries(ranks.map((key,i)=>[key,i+1]));
  return {seats,entries:Object.fromEntries(ranks.map((key,i)=>[key,indices.get(seedOrder[i])!])),seedRanks,
    receipt:{mode:"seeded",drawSeed:"explicit-order",byeRecipients:openingByes(seats).map(({qualifier:slot})=>({slot,seed:seedRanks[slot]}))}};
}
