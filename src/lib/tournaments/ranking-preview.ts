import { calculateProvisionalAwards, markBestTen, verifiedPlacements, type SportingResult } from "./sporting-record.ts";
import type { PublicRun } from "./round-robin.ts";
import type { Tier } from "../events/sanction.ts";

export type PreviewPlayer={name:string;person?:string};
export type PreviewEdition={eventSlug:string;divisionId:string;event:string;division:string;date:string;revision:number;
  result:PublicRun;tier:Tier;players:PreviewPlayer[][]};
const key=(edition:PreviewEdition)=>JSON.stringify([edition.eventSlug,edition.divisionId]);
const seasonOf=(edition:PreviewEdition)=>Number(edition.date.slice(0,4));

export function projectMixedPoints(verified:PreviewEdition[],selected:PreviewEdition){
  // One source per division. Replacing an edition must never add a second award.
  const editions=new Map<string,PreviewEdition>();
  for(const edition of [...verified,selected]){
    if(!Number.isInteger(seasonOf(edition))||seasonOf(edition)!==seasonOf(selected))continue;
    const existing=editions.get(key(edition));
    if(!existing||existing.revision<=edition.revision)editions.set(key(edition),edition);
  }
  const byPerson=new Map<string,SportingResult[]>();
  let current:{pair:number;players:{name:string;record:SportingResult;person?:string}[]}[]=[];
  let fieldSize=0;
  for(const [id,edition] of editions){
    const isSelected=id===key(selected), season=seasonOf(edition);
    const estimate=calculateProvisionalAwards(edition.result,{tier:edition.tier,discipline:"mixed-doubles",season});
    const placements=verifiedPlacements(edition.result), counts=new Map<string,number>();
    for(const pair of edition.players)for(const p of pair)if(p.person)counts.set(p.person,(counts.get(p.person)??0)+1);
    const pairs=[];
    for(const [slot,award] of Object.entries(estimate.awards)){
      const pair=Number(slot),placement=placements.get(pair);
      if(!placement)continue;
      const players=(edition.players[pair]??[]).map(player=>{
        const person=player.person&&counts.get(player.person)===1?player.person:undefined;
        const record:SportingResult={eventSlug:edition.eventSlug,divisionId:edition.divisionId,event:edition.event,division:edition.division,
          date:edition.date,revision:edition.revision,placement,award:{...award,tier:estimate.tier,discipline:estimate.discipline,season,policy:estimate.policy,counted:false}};
        if(person){
          const own=byPerson.get(person)??[];
          own.push(record);byPerson.set(person,own);
        }
        return {name:player.name,record,person};
      });
      pairs.push({pair,players});
    }
    if(isSelected){current=pairs;fieldSize=estimate.fieldSize;}
  }
  for(const records of byPerson.values())markBestTen(records);
  return {tier:selected.tier,season:seasonOf(selected),fieldSize,
    pairs:current.map(({pair,players})=>({pair,label:selected.result.pairs[pair],players:players.map(({name,person,record})=>({
      name,points:record.award!.points,placePoints:record.award!.placePoints,fieldPercent:record.award!.fieldPercent,
      state:person?(record.award!.counted?"counts" as const:"outside" as const):"pending" as const,placement:record.placement,
    }))}))};
}
