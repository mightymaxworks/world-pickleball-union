import { isSourceMarker } from "../scheduling/participant-overlap.ts";
import { scheduleParticipants } from "./live-pools.ts";
import type { RunState } from "./round-robin.ts";

type Division = {name:string; division:string; state:RunState};

export function scheduleEntryCapacity(divisions:readonly Division[],players:Map<string,string[]>){
  const people=new Map<string,{name:string;entries:Map<string,{name:string;booked:boolean}>}>();
  for(const division of divisions){
    const awaiting=new Set(division.state.matches.filter(match=>!match.outcome&&!(match.time&&match.court))
      .flatMap(match=>scheduleParticipants(division.state,match)));
    division.state.pairs.forEach((pair,index)=>{
      const names=pair.label.split(/\s+\/\s+/);
      (players.get(pair.id)??[]).filter(id=>!isSourceMarker(id)).forEach((id,side)=>{
        const person=people.get(id)??{name:names[side]??pair.label,entries:new Map()};
        person.entries.set(division.division,{name:division.name,booked:!awaiting.has(index)});
        people.set(id,person);
      });
    });
  }
  return [...people.values()].filter(person=>person.entries.size>1).map(person=>{
    const entries=[...person.entries.values()];
    return {name:person.name,recommended:entries.filter(entry=>entry.booked).length,entered:entries.length,
      waiting:entries.filter(entry=>!entry.booked).map(entry=>entry.name)};
  }).sort((a,b)=>(b.entered-b.recommended)-(a.entered-a.recommended)||b.entered-a.entered||a.name.localeCompare(b.name));
}
