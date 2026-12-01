import { isActive, standings, type Division, type Draw, type Result } from "./draw.ts";
import type { Placement } from "../tournaments/sporting-record.ts";

export function rehearsalPlacements(draw:Draw,division:Division,results:Map<string,Result>){
  const games=draw.games.filter(game=>game.division===division.id&&isActive(game,results));
  const scored=games.filter(game=>results.has(game.id)).length;
  const complete=games.length>0&&scored===games.length&&(division.format!=="pools"||games.some(game=>!game.group));
  const placements=new Map<string,Placement>();
  if(!complete)return {placements,scored,complete};

  const groups=draw.groups.filter(group=>group.division===division.id&&group.games.length);
  for(const group of groups){
    for(const row of standings(group,results)){
      placements.set(row.entry.id,groups.length===1&&division.format==="round-robin"?
        {place:row.place,stage:"round-robin"}:{place:row.place,stage:"pools",pool:group.name});
    }
  }
  const bracket=games.filter(game=>!game.group);
  const final=bracket.findLast(game=>game.stage==="Final"||game.stage==="Grand final"||game.onlyIfBWon);
  if(final){
    if(division.format!=="double-elimination"){
      for(const game of bracket){
        if(game===final)continue;
        const result=results.get(game.id);
        if(result)placements.set(result.loser.id,{place:2**(final.round-game.round)+1,stage:"knockout"});
      }
    }
    const result=results.get(final.id);
    if(result){
      placements.set(result.winner.id,{place:1,stage:"final"});
      placements.set(result.loser.id,{place:2,stage:"final"});
    }
  }
  return {placements,scored,complete};
}
