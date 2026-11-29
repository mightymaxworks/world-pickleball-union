import { editGroup, makeDraw, playDraw, readyWave, swapSeeds, type Draw, type GroupEdit, type SeedEdit, type Division } from "./draw.ts";
import { type Fixture, type Settings } from "./fixture.ts";
import { allocate, type Schedule } from "./schedule.ts";

export type Rehearsal={fixture:Fixture;draw:Draw;settings:Settings;schedule:Schedule;played:Set<string>;keptGroups:Set<string>;upset?:string;withdrawn?:string};
export function createRehearsal(fixture:Fixture):Rehearsal {
  const draw=makeDraw(fixture.divisions);
  return {fixture,draw,schedule:allocate(fixture,draw,playDraw(draw,null)),settings:fixture.settings,played:new Set(),keptGroups:new Set()};
}
export const resultsFor=(r:Rehearsal)=>playDraw(r.draw,r.played,716,r.upset,r.withdrawn);
export const projection=(r:Rehearsal)=>playDraw(r.draw,null,716,r.upset,r.withdrawn);

function keepPlayed(r:Rehearsal):Schedule {
  return {unplaced:r.schedule.unplaced,slots:new Map([...r.schedule.slots].map(([id,s])=>[id,(r.played.has(s.game)?{...s,pinned:true}:s)]))};
}
export function replaceSettings(r:Rehearsal,settings:Settings):Rehearsal {
  return {...r,settings,schedule:allocate(r.fixture,r.draw,projection(r),settings,keepPlayed(r),"__preserve_other_times")};
}
export function changeRequiredDay(r:Rehearsal,division:string,day?:number) {
  if(day!==undefined&&(!Number.isInteger(day)||day<0||day>=r.fixture.days.length))return r;
  const divisions=r.draw.divisions.map(d=>d.id===division?{...d,requiredDay:day}:d);
  const draw=makeDraw(divisions);
  return {...r,draw,schedule:allocate(r.fixture,draw,playDraw(draw,null,716,r.upset,r.withdrawn),r.settings,keepPlayed(r),"__preserve_other_times")};
}

function replaceDivision(r:Rehearsal,division:Division,keepGroupMatches=false):Rehearsal {
  const draw=makeDraw(r.draw.divisions.map(d=>d.id===division.id?division:d));
  const kept=(id:string)=>{
    const game=r.draw.byId.get(id);
    if(game?.division!==division.id)return true;
    if(!keepGroupMatches||!game.group)return false;
    const old=r.draw.groupById.get(game.group)?.entries,now=draw.groupById.get(game.group)?.entries;
    return !!old&&!!now&&old.length===now.length&&old.every((entry,i)=>entry.id===now[i].id);
  };
  const played=new Set([...r.played].filter(kept));
  const upset=r.upset&&kept(r.upset)?r.upset:undefined;
  const oldSchedule=keepPlayed(r);
  const prior={unplaced:oldSchedule.unplaced,slots:new Map([...oldSchedule.slots].filter(([,slot])=>kept(slot.game)))};
  const extraMinutes=Object.fromEntries(Object.entries(r.settings.extraMinutes??{}).filter(([slot])=>kept(slot.slice(0,slot.lastIndexOf(".")))));
  const settings={...r.settings,extraMinutes};
  const schedule=allocate(r.fixture,draw,playDraw(draw,null,716,upset,r.withdrawn),settings,prior,"__preserve_other_times");
  return {...r,draw,played,upset,schedule,settings};
}
export function keepGroup(r:Rehearsal,group:string):Rehearsal {
  if(!r.draw.groupById.has(group))return r;
  const keptGroups=new Set(r.keptGroups);
  if(keptGroups.has(group))keptGroups.delete(group);else keptGroups.add(group);
  return {...r,keptGroups};
}
export function moveEntrant(r:Rehearsal,edit:GroupEdit) {
  const d=r.draw.divisions.find(d=>d.id===edit.division);
  const from=d?.groups.findIndex(g=>g.some(e=>e.id===edit.entry));
  if(r.keptGroups.has(edit.division+"-group-"+from)||r.keptGroups.has(edit.division+"-group-"+edit.group))return null;
  const updated=d&&editGroup(d,edit);
  return updated?replaceDivision(r,updated,true):null;
}
export function exchangeSeeds(r:Rehearsal,edit:SeedEdit) {
  const d=r.draw.divisions.find(d=>d.id===edit.division);
  const updated=d&&!d.groups.length&&swapSeeds(d,edit);
  return updated?replaceDivision(r,updated):null;
}

export function changeTeamLineup(r:Rehearsal,division:string,entry:string,a:number,b:number):Rehearsal|null {
  const d=r.draw.divisions.find(d=>d.id===division&&d.unit==="teams"),team=d?.entries.find(e=>e.id===entry);
  if(!d||!team||!Number.isInteger(a)||!Number.isInteger(b)||a===b||a<0||b<0||a>=team.players.length||b>=team.players.length)return null;
  const players=[...team.players];[players[a],players[b]]=[players[b],players[a]];
  const update=(e:typeof team)=>e.id===entry?{...e,players}:e;
  return replaceDivision(r,{...d,entries:d.entries.map(update),groups:d.groups.map(g=>g.map(update))});
}

export function nextRound(r:Rehearsal,division:string) {
  const wave=readyWave(r.draw,division,resultsFor(r));
  return {state:wave.length?{...r,played:new Set([...r.played,...wave.map(g=>g.id)])}:r,count:wave.length};
}
export function runAll(r:Rehearsal):Rehearsal {
  return {...r,played:new Set(projection(r).keys())};
}
export function replay(r:Rehearsal):Rehearsal {
  return {...r,played:new Set()};
}
export function forceUpset(r:Rehearsal,division:string):Rehearsal|null {
  const target=readyWave(r.draw,division,resultsFor(r))[0];
  if(!target||r.upset&&r.played.has(r.upset))return null;
  const model={...r,upset:target.id};
  return replaceSettings(model,model.settings);
}
export function withdraw(r:Rehearsal,entry:string):Rehearsal|null {
  if(r.played.size||!r.draw.entries.has(entry))return null;
  const model={...r,withdrawn:entry};
  return replaceSettings(model,model.settings);
}
