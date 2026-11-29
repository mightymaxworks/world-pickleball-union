import { editGroup, makeDraw, playDraw, readyWave, swapSeeds, type Draw, type GroupEdit, type SeedEdit, type Division } from "./draw.ts";
import { type Fixture, type Settings } from "./fixture.ts";
import { allocate, moveSlots, scanConflicts, suggestTimes, type Conflict, type Schedule, type Slot } from "./schedule.ts";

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
  const previous=r.settings.divisionWindows?.[division];
  const window=previous??{days:[],start:0,end:1440,minutes:r.settings.minutes,rest:r.settings.rest,split:true};
  const settings=r.fixture.entryMode?{...r.settings,divisionWindows:{...r.settings.divisionWindows,[division]:{...window,preferred:undefined,days:day===undefined?[]:[day],split:day===undefined?window.split:false}}}:r.settings;
  return {...r,draw,settings,schedule:allocate(r.fixture,draw,playDraw(draw,null,716,r.upset,r.withdrawn),settings,keepPlayed(r),"__preserve_other_times")};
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

export type IssueTarget={conflict:Conflict}|{unplaced:Schedule["unplaced"][number]};
export type CheckedFix={state:Rehearsal;before?:Slot;after:Slot};
export function checkedFix(r:Rehearsal,issue:IssueTarget):CheckedFix|null {
  const projected=projection(r),visible=resultsFor(r),baseline=scanConflicts(r.draw,r.schedule,visible,r.settings.rest);
  const pair=(i:Conflict)=>[i.a.id,i.b.id].sort().join("|");
  const current=new Set(baseline.map(i=>i.kind+":"+pair(i)));
  const pending="unplaced" in issue?issue.unplaced:undefined;
  const ids="conflict" in issue?[issue.conflict.b.id,issue.conflict.a.id]:[issue.unplaced.id];
  for(const id of ids){
    const before=r.schedule.slots.get(id);
    const game=r.draw.byId.get(before?.game??pending?.game??"");
    if(!game||r.played.has(game.id)||before?.pinned)continue;
    const rule=r.settings.divisionWindows?.[game.division];
    // Use the existing move validator for both changes and a first placement.
    // The placeholder is excluded from occupancy by the move checker.
    const anchor:Slot=before??{id,game:game.id,line:Number(id.split(".").at(-1)),day:0,court:1,start:-5,
      minutes:(rule?.minutes??r.settings.minutes)+(r.settings.extraMinutes?.[id]??0),rest:rule?.rest,pinned:false};
    const against=before?r.schedule:{...r.schedule,slots:new Map(r.schedule.slots).set(id,anchor)};
    const near={day:before?.day??0,court:before?.court??1,start:before?.start??-5};
    for(const target of suggestTimes(r.fixture,r.draw,against,r.settings,projected,[id],near)){
      const checked=moveSlots(r.fixture,r.draw,against,r.settings,projected,[id],target);
      if("error" in checked)continue;
      const risks=scanConflicts(r.draw,checked.schedule,visible,r.settings.rest);
      if(risks.some(i=>!current.has(i.kind+":"+pair(i)))||"conflict" in issue&&risks.some(i=>pair(i)===pair(issue.conflict)))continue;
      return {state:{...r,schedule:checked.schedule},before,after:checked.changed[0]};
    }
  }
  return null;
}
