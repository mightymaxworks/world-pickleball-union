import { ladderTiming } from "@/lib/tournaments/ladder-clock";
import type { ReactNode } from "react";
import { openingByes, slotLabel, type Seat } from "@/lib/rehearsal/pool-draw";
import { outcomeGames, outcomeWinner, outcomeText, type Match } from "@/lib/tournaments/round-robin";
import type { PlayerIdentity } from "@/lib/tournaments/player-avatar";
import type { LadderMatch, LadderSide } from "./draw-ladder";

export function buildMatchLadder(pairs:string[],draw:{seats:Seat[];entries:Record<string,number>;seedRanks?:Record<string,number>},fixtures:Match[],official:boolean,timing?:{date:string;timezone:string},action?:(m:Match)=>ReactNode,projection?:(m:Match,pair:number)=>ReactNode,reference?:(m:Match)=>string,identities?:Readonly<Record<number,readonly PlayerIdentity[]>>):LadderMatch[]{
  const labels=new Map(fixtures.map((m,i)=>[m.id,"Match "+(i+1)]));
  const qualifierLabels=new Map(Object.entries(draw.entries).map(([key,pair])=>[pair,key.startsWith("seed-")?"Seed "+draw.seedRanks?.[key]:"Pool "+slotLabel(key).slice(0,-1)+" · "+(key.endsWith(":1")?"1st":"2nd")+" place"]));
  const byes=openingByes(draw.seats);
  const seeds=new Map(Object.entries(draw.entries).flatMap(([key,pair])=>(key.endsWith(":1")||key.startsWith("seed-"))&&draw.seedRanks?.[key]?[[pair,draw.seedRanks[key]] as const]:[]));
  const ladder=fixtures.map((m):LadderMatch=>{
    const position=m.placement?0:Number(m.id.split("-").at(-1));
    const field=draw.seats.length/2**(m.round-1);
    const side=(index:0|1):LadderSide=>{
      const pair=index===0?m.a:m.b;
      const from="knockout-"+(m.round-1)+"-"+(position*2+index),prior=labels.get(from);
      const result=m.outcome,score=result&&result.kind!=="walkover"?outcomeGames(result).map(g=>g[index]).join(" · "):undefined;
      const won=result&&outcomeWinner(result)===(index===0?"a":"b");
      const bye=m.round===2?byes.find(b=>b.index===position*2+index):undefined;
      return {name:pairs[pair]??"To be decided",players:pair>=0?identities?.[pair]:undefined,seed:seeds.get(pair),from:prior?from:bye?"opening-bye-"+bye.index:undefined,
        source:prior?(m.placement?"Loser of ":"Winner of ")+prior:bye?"Advanced by bye":qualifierLabels.get(pair)?(m.round>1?"Bye · ":"")+qualifierLabels.get(pair):undefined,score,won,projection:pair>=0?projection?.(m,pair):undefined};
    };
    return {id:m.id,position:m.round===1?position:undefined,label:labels.get(m.id)!,round:m.placement?"Third-place playoff":field===2?"Final":field===4?"Semifinals":field===8?"Quarterfinals":"Round of "+field,
      sides:[side(0),side(1)],status:m.outcome?m.outcome.kind==="walkover"?"Walkover":"Complete":m.startedAt?"In play":!official?"Preview":m.court?"Scheduled":"Not scheduled",
      timing:timing?ladderTiming({...m,date:m.date??timing.date},timing.timezone):undefined,
      meta:[reference?.(m),!timing&&m.court&&m.time?m.time+" · "+m.court:undefined,m.outcome?.kind==="series"?outcomeText(m.outcome).split(" · ")[0]:undefined].filter(Boolean).join(" · ")||undefined,
      action:official?action?.(m):undefined};
  });
  if(!byes.length)return ladder;
  const round=ladder.find(m=>m.position!==undefined)?.round??(draw.seats.length===4?"Semifinals":"Round of "+draw.seats.length);
  const opening:LadderMatch[]=byes.map(({index,qualifier})=>({id:"opening-bye-"+index,label:draw.seedRanks?.[qualifier]?"Seed "+draw.seedRanks[qualifier]+" · Bye":"Opening position "+(index+1),round,position:index,status:"Bye",
    sides:[{name:pairs[draw.entries[qualifier]]??"Pool place pending",players:identities?.[draw.entries[qualifier]],source:qualifierLabels.get(draw.entries[qualifier])},{name:"No opponent",source:"Advances automatically"}]}));
  return [...ladder.filter(m=>m.position!==undefined),...opening].sort((a,b)=>a.position!-b.position!).concat(ladder.filter(m=>m.position===undefined));
}

