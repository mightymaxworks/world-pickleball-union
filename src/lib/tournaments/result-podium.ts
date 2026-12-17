import {outcomeWinner,type PublicRun} from "./round-robin.ts";
import type {TeamResultEdition} from "../team-events/publication.ts";

export type PodiumEntry={place:1|2|3|4;name:string};

// The display is not an awards/ranking calculator. Never infer a bronze from a semifinal loss,
// combine places across separate pools, or fabricate a fourth-place result.
export function individualPodium(result:PublicRun):PodiumEntry[]{
  const entries:PodiumEntry[]=[];
  const add=(place:PodiumEntry["place"],pair:number)=>{
    const name=result.pairs[pair];
    if(name)entries.push({place,name});
  };
  if(result.final){
    add(1,result.final.winner);add(2,result.final.runnerUp);
    const bronze=result.matches.find(match=>match.placement==="third-place"&&match.outcome);
    if(bronze?.outcome){
      const winner=outcomeWinner(bronze.outcome);
      add(3,bronze[winner]);add(4,bronze[winner==="a"?"b":"a"]);
    }
  }else if(!result.bracket&&!result.pools){
    for(const row of result.standings)if(row.place>=1&&row.place<=4)add(row.place as PodiumEntry["place"],row.pair);
  }
  return entries.sort((a,b)=>a.place-b.place);
}
export function teamPodium(result:TeamResultEdition):PodiumEntry[]{
  if(!result.champion)return [];
  const entries:PodiumEntry[]=[{place:1,name:result.champion}];
  const final=result.ties.find(tie=>tie.stage==="final"&&tie.teams[tie.winner==="a"?0:1]===result.champion);
  if(final)entries.push({place:2,name:final.teams[final.winner==="a"?1:0]});
  return entries;
}
