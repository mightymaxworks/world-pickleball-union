import {outcomeWinner,type PublicRun} from "./round-robin.ts";
import type {TeamResultEdition} from "../team-events/publication.ts";

export type PodiumEntry={place:1|2|3|4;name:string;entrantIndex?:number};

// The display is not an awards/ranking calculator. Never infer a bronze from a semifinal loss,
// combine places across separate pools, or fabricate a fourth-place result.
export function individualPodium(result:PublicRun):PodiumEntry[]{
  const entries:PodiumEntry[]=[];
  const add=(place:PodiumEntry["place"],pair:number)=>{
    const name=result.pairs[pair];
    if(name)entries.push({place,name,entrantIndex:pair});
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
// Only call with a verified champion. A runner-up is awarded only to the
// other finalist of a verified final, never inferred from incomplete pools.
export function verifiedTeamPlacings(champion:string|undefined,finalTeams?:readonly string[],bronze?:{teams:readonly string[];winner:string}):PodiumEntry[]{
  if(!champion)return [];
  const entries:PodiumEntry[]=[{place:1,name:champion}];
  if(finalTeams?.length===2&&finalTeams.includes(champion)){
    const runnerUp=finalTeams.find(name=>name!==champion);
    if(runnerUp)entries.push({place:2,name:runnerUp});
  }
  if(finalTeams?.length===2&&entries.length===2&&bronze?.teams.length===2&&bronze.teams.includes(bronze.winner)&&
    new Set([...finalTeams,...bronze.teams]).size===4){
    entries.push({place:3,name:bronze.winner},{place:4,name:bronze.teams.find(name=>name!==bronze.winner)!});
  }
  return entries;
}
export function teamPodium(result:TeamResultEdition):PodiumEntry[]{
  const final=result.ties.find(tie=>tie.stage==="final"&&!tie.placement&&tie.teams[tie.winner==="a"?0:1]===result.champion);
  const bronze=result.ties.find(tie=>tie.placement==="third-place");
  return verifiedTeamPlacings(result.champion,final?.teams,bronze?{teams:bronze.teams,winner:bronze.teams[bronze.winner==="a"?0:1]}:undefined);
}

