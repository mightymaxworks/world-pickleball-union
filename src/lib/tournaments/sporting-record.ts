import type { Tier } from "../events/sanction.ts";
import { outcomeWinner, type PublicRun } from "./round-robin.ts";

export type Placement={place:number;stage:"final"|"knockout"|"round-robin"}|{place:number;stage:"pools";pool:string};
export type PilotDiscipline="mens-doubles"|"womens-doubles"|"mixed-doubles";
export type RankingPolicyInput={tier:Tier;discipline:PilotDiscipline;season:number};
export const PROVISIONAL_POLICY="doubles-preview-v1";
const tierBase:Readonly<Record<Tier,number>>={T1:1000,T2:750,T3:500,T4:300,T5:150};
export const disciplineLabel:Record<PilotDiscipline,string>={"mens-doubles":"Men’s doubles","womens-doubles":"Women’s doubles","mixed-doubles":"Mixed doubles"};
export type Award={points:number;placePoints:number;fieldPercent:number};
export type AwardEdition=RankingPolicyInput&{policy:typeof PROVISIONAL_POLICY;fieldSize:number;awards:Record<string,Award>};
export type SportingResult={
  eventSlug:string;divisionId:string;event:string;division:string;date:string;partner?:string;revision:number;
  placement:Placement;award?:Award&RankingPolicyInput&{counted:boolean;policy:typeof PROVISIONAL_POLICY};
};

export type SportingRecord={records:SportingResult[];seasons:{season:number;discipline:PilotDiscipline;counted:number;points:number}[]};

export function verifiedPlacements(result:PublicRun):Map<number,Placement>{
  const placements=new Map<number,Placement>();
  for(const row of result.standings)placements.set(row.pair,{place:row.place,stage:"round-robin"});
  for(const pool of result.pools??[])for(const row of pool.rows)placements.set(row.pair,{place:row.place,stage:"pools",pool:pool.name});
  if(result.bracket&&result.final){
    for(const match of result.matches){
      if(match.stage!=="knockout"||match.placement||!match.outcome)continue;
      const loser=outcomeWinner(match.outcome)==="a"?match.b:match.a;
      placements.set(loser,{place:result.bracket.seats.length/2**match.round+1,stage:"knockout"});
    }
    const playoff=result.matches.find(match=>match.placement==="third-place");
    if(playoff?.outcome){
      const winner=outcomeWinner(playoff.outcome);
      placements.set(playoff[winner],{place:3,stage:"knockout"});
      placements.set(playoff[winner==="a"?"b":"a"],{place:4,stage:"knockout"});
    }
    placements.set(result.final.winner,{place:1,stage:"final"});
    placements.set(result.final.runnerUp,{place:2,stage:"final"});
  }
  return placements;
}

export function pilotDiscipline(kind:unknown,minimumAge:unknown):PilotDiscipline|undefined{
  // Do not silently merge age divisions or uncategorised Open Doubles into a discipline.
  if(minimumAge!==undefined)return undefined;
  return kind==="mens-doubles"||kind==="womens-doubles"?kind:kind==="mixed"?"mixed-doubles":undefined;
}

// Shared by the in-play projection and the verified-result preview.
export function provisionalPlacementAward(tier:Tier,fieldSize:number,placement:Pick<Placement,"place"|"stage">):Award{
  const fieldPercent=fieldSize<=4?50:fieldSize<8?75:100;
  const placePercent=placement.stage==="pools"?10:placement.place===1?100:placement.place===2?70:placement.place<=4?45:placement.place<=8?30:20;
  const placePoints=Math.round(tierBase[tier]*placePercent/100);
  return {placePoints,fieldPercent,points:Math.round(placePoints*fieldPercent/100)};
}

export function calculateProvisionalAwards(result:PublicRun,input:RankingPolicyInput):AwardEdition{
  const fieldSize=result.pairs.length;
  const awards:AwardEdition["awards"]={};
  // Walkover policy is not approved. Keep this verified result visible without a points estimate.
  if(result.bracket&&result.final&&result.pools&&fieldSize>=4&&result.matches.length&&
    result.matches.every(match=>match.outcome&&match.outcome.kind!=="walkover")){
    for(const [pair,placement] of verifiedPlacements(result))
      awards[pair]=provisionalPlacementAward(input.tier,fieldSize,placement);
  }
  return {...input,policy:PROVISIONAL_POLICY,fieldSize,awards};
}

export function markBestTen(records:SportingResult[]){
  const byTrack=new Map<string,SportingResult[]>();
  for(const result of records){
    if(!result.award)continue;
    result.award.counted=false;
    const key=result.award.season+":"+result.award.discipline, ranked=byTrack.get(key)??[];
    ranked.push(result);byTrack.set(key,ranked);
  }
  const seasons=[...byTrack.values()].map(group=>{
    group.sort((a,b)=>b.award!.points-a.award!.points||a.date.localeCompare(b.date)||
      a.eventSlug.localeCompare(b.eventSlug)||a.divisionId.localeCompare(b.divisionId));
    const {season,discipline}=group[0].award!;
    for(const row of group.slice(0,10))row.award!.counted=true;
    return {season,discipline,counted:Math.min(10,group.length),points:group.slice(0,10).reduce((sum,row)=>sum+row.award!.points,0)};
  });
  return seasons.sort((a,b)=>b.season-a.season||a.discipline.localeCompare(b.discipline));
}
