import type { Tier } from "../events/sanction.ts";
import { knockoutMatches, liveKnockoutQualifiers, livePoolTables } from "./live-pools.ts";
import { outcomeWinner, type RunState } from "./round-robin.ts";
import { provisionalPlacementAward } from "./sporting-record.ts";

export type RoundPointsLine={label:string;points:number};
export type RoundPointsEntry={now:RoundPointsLine;nextWin?:RoundPointsLine;match?:string};
export type RoundPoints={entries:Record<number,RoundPointsEntry>;paused?:"walkover"};

export function projectRoundPoints(state:RunState,tier:Tier):RoundPoints|undefined {
  const {pools,pairs}=state;
  const size=pairs.length;
  if(!pools||size<4)return;
  if(state.matches.some(m=>m.outcome?.kind==="walkover"))return {entries:{},paused:"walkover"};

  const tables=livePoolTables(state), allDone=tables.every(t=>t.complete);
  const qualified=new Set(liveKnockoutQualifiers(state,tables).map(q=>q.pair));
  const entries:RoundPoints["entries"]={};
  for(const group of pools.groups)for(const pair of group){
    if(allDone&&qualified.has(pair))continue;
    entries[pair]={now:{label:allDone?"Pool finish":"If eliminated in pools",points:provisionalPlacementAward(tier,size,{stage:"pools",place:0}).points}};
  }
  const draw=pools.knockout;
  if(!draw)return {entries};
  const placeLine=(place:number,label:string):RoundPointsLine=>({label,points:provisionalPlacementAward(tier,size,{stage:place<=2?"final":"knockout",place}).points});
  for(const match of knockoutMatches(state)){
    if(match.placement){
      if(match.outcome){
        const winner=outcomeWinner(match.outcome);
        entries[match[winner]]={match:match.id,now:placeLine(3,"Third place")};
        entries[match[winner==="a"?"b":"a"]]={match:match.id,now:placeLine(4,"Fourth place")};
      }else for(const pair of [match.a,match.b])if(pair>=0)
        entries[pair]={match:match.id,now:placeLine(4,"If fourth"),nextWin:placeLine(3,"If third")};
      continue;
    }
    const place=draw.seats.length/2**match.round+1;
    if(match.outcome){
      const winner=outcomeWinner(match.outcome),loser=winner==="a"?"b":"a";
      const finish=place===2?"Runner-up":"Eliminated · top "+(place-1)*2;
      entries[match[loser]]={match:match.id,now:placeLine(place,finish)};
      if(place===2)entries[match[winner]]={match:match.id,now:placeLine(1,"Champion")};
    }else{
      for(const pair of [match.a,match.b])if(pair>=0)
        entries[pair]={match:match.id,now:placeLine(place,place===2?"If runner-up":"If eliminated here"),
          nextWin:placeLine(place===2?1:(place-1)/2+1,place===2?"If champion":"If they win · minimum")};
    }
  }
  return {entries};
}
