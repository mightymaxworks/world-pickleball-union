import { parseOutcome, outcomeWinner, type MatchFormats, type Outcome } from "../tournaments/round-robin.ts";
import { dependencies, isActive, resolve, slotId, eligibleStandings, editGroup, makeDraw, playDraw, readyWave, swapSeeds, type Draw, type GroupEdit, type SeedEdit, type Division } from "./draw.ts";
import { buildBracket, validateBracket, type Qualifier, type Seat } from "./pool-draw.ts";
import { pointsOf, poolDefaults, previewPlan, seedDivision, type PoolPlan, type PoolSettings } from "./pool-plan.ts";
import { type Fixture, type Settings } from "./fixture.ts";
import { allocate, moveSlots, scanConflicts, suggestTimes, type Conflict, type Schedule, type Slot } from "./schedule.ts";
import { readGroupEdit, sameGroups } from "../tournaments/group-edits.ts";
import type { LeagueScoring } from "../tournaments/league.ts";

export type Rehearsal={fixture:Fixture;draw:Draw;settings:Settings;schedule:Schedule;played:Set<string>;manual?:Map<string,Outcome>;started?:Set<string>;keptGroups:Set<string>;upset?:string;withdrawn?:string};
export function createRehearsal(fixture:Fixture):Rehearsal {
  const draw=makeDraw(fixture.divisions);
  const matchKey=(division:string,a:number,b:number)=>division+":"+Math.min(a,b)+":"+Math.max(a,b);
  const kept=new Map(fixture.keptDraftTimes?.map(t=>[matchKey(t.division,t.seedA,t.seedB),t]));
  const prior:Schedule={slots:new Map(),unplaced:[]};
  if(kept.size)for(const g of draw.games){
    if(!g.group||g.a.type!=="entry"||g.b.type!=="entry")continue;
    const time=kept.get(matchKey(g.division,draw.entries.get(g.a.id)!.seed,draw.entries.get(g.b.id)!.seed));
    if(!time)continue;
    const id=slotId(g,0);
    prior.slots.set(id,{...time,id,game:g.id,line:0,pinned:true});
  }
  return {fixture,draw,schedule:allocate(fixture,draw,playDraw(draw,null),fixture.settings,prior),settings:fixture.settings,played:new Set(),keptGroups:new Set()};
}
export const resultsFor=(r:Rehearsal)=>playDraw(r.draw,r.played,716,r.upset,r.withdrawn,r.manual);
export const projection=(r:Rehearsal)=>playDraw(r.draw,null,716,r.upset,r.withdrawn,r.manual);

function keepPlayed(r:Rehearsal):Schedule {
  return {unplaced:r.schedule.unplaced,slots:new Map([...r.schedule.slots].map(([id,s])=>[id,(r.played.has(s.game)||r.started?.has(s.game)?{...s,pinned:true}:s)]))};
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
  return {...r,draw,settings,schedule:allocate(r.fixture,draw,playDraw(draw,null,716,r.upset,r.withdrawn,r.manual),settings,keepPlayed(r),"__preserve_other_times")};
}

function replaceDivision(r:Rehearsal,division:Division,keepGroupMatches=false,keepKnockout=false):Rehearsal {
  const draw=makeDraw(r.draw.divisions.map(d=>d.id===division.id?division:d));
  const dBefore=r.draw.divisions.find(d=>d.id===division.id);
  const kept=(id:string)=>{
    const game=r.draw.byId.get(id);
    if(game?.division!==division.id)return true;
    const next=draw.byId.get(id);
    if(!next)return false;
    if(!game.group)return keepKnockout;
    if(!keepGroupMatches)return false;
    const previous=dBefore?.groups?.[Number(game.group.split("-").at(-1))],updated=division.groups[Number(game.group.split("-").at(-1))];
    return previous?.length===updated?.length&&previous?.every((e,i)=>e.id===updated[i].id)&&
      next.a.id===game.a.id&&next.b.id===game.b.id;
  };
  const played=new Set([...r.played].filter(kept));
  const manual=new Map([...r.manual??[]].filter(([id])=>kept(id)));
  const started=new Set([...r.started??[]].filter(kept));
  const upset=r.upset&&kept(r.upset)?r.upset:undefined;
  const oldSchedule=keepPlayed(r);
  const prior={unplaced:oldSchedule.unplaced,slots:new Map([...oldSchedule.slots].filter(([,slot])=>kept(slot.game)))};
  const extraMinutes=Object.fromEntries(Object.entries(r.settings.extraMinutes??{}).filter(([slot])=>kept(slot.slice(0,slot.lastIndexOf(".")))));
  const settings={...r.settings,extraMinutes};
  const schedule=allocate(r.fixture,draw,playDraw(draw,null,716,upset,r.withdrawn,manual),settings,prior,"__preserve_other_times");
  return {...r,draw,played,manual,started,upset,schedule,settings};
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
  if(d?.poolPlan?.certified||divisionHasStarted(r,edit.division))return null;
  const updated=d&&editGroup(d,edit);
  if(!updated)return null;
  if(updated.poolPlan){
    const previous=updated.poolPlan;
    updated.poolPlan=previewPlan(updated,{...previous.settings,method:"manual"},previous.manual);
  }
  return replaceDivision(r,updated,true);
}
export function exchangeSeeds(r:Rehearsal,edit:SeedEdit) {
  const d=r.draw.divisions.find(d=>d.id===edit.division);
  const updated=d&&!divisionHasStarted(r,edit.division)&&!d.groups.length&&swapSeeds(d,edit);
  return updated?replaceDivision(r,updated):null;
}

export type PlanChange={state:Rehearsal}|{error:string};

export function rehearsalPoolCounts(d:Division){
  const minSize=d.format==="round-robin"?2:3;
  return [...new Set([...Array.from({length:Math.floor(d.entries.length/minSize)},(_,i)=>i+1),d.groups.length])].sort((a,b)=>a-b);
}

export function editRehearsalGroups(r:Rehearsal,id:string,groups:string[][],scoring?:LeagueScoring):PlanChange{
  const division=r.draw.divisions.find(d=>d.id===id);
  if(!division?.groups.length)return {error:"This division has no groups."};
  if(division.poolPlan?.certified||divisionHasStarted(r,id))return {error:"Groups are locked in this rehearsal."};
  const entries=new Map(division.entries.map(entry=>[entry.id,entry]));
  const layout=readGroupEdit(groups,[...entries.keys()],rehearsalPoolCounts(division),16);
  if(!layout)return {error:"Check the entries and the size of each pool."};
  const changed=!sameGroups(division.groups.map(group=>group.map(entry=>entry.id)),layout);
  const kept=division.groups.some((group,i)=>r.keptGroups.has(id+"-group-"+i)&&
    (!layout[i]||!sameGroups([group.map(entry=>entry.id)],[layout[i]])));
  if(changed&&kept)return {error:"Unlock the kept pools before changing their entries."};
  const updated={...division,groups:changed?layout.map(group=>group.map(entry=>entries.get(entry)!)):division.groups,
    leagueScoring:scoring??division.leagueScoring};
  if(changed&&division.format==="pools"){
    const previous=division.poolPlan;
    updated.poolPlan=previewPlan(updated,{...(previous?.settings??poolDefaults(id)),method:"manual"},previous?.manual);
  }
  return {state:replaceDivision(r,updated,true,!changed)};
}

export function updatePoolDraw(r:Rehearsal,id:string,settings:PoolSettings,count:number,manual?:Seat[],reseed=false):PlanChange {
  const d=r.draw.divisions.find(d=>d.id===id&&d.format==="pools");
  if(!d||!d.groups.length)return {error:"This division has no pools."};
  if(d.poolPlan?.certified)return {error:"The rehearsal draw is locked. Undo it before changing pool settings."};
  if(divisionHasStarted(r,id)&&(reseed||!d.poolPlan||settings.advance!==d.poolPlan.settings.advance||settings.method!==d.poolPlan.settings.method))return {error:"Pool membership and qualification rules are locked once play starts."};
  if(reseed&&d.poolPlan?.settings.withdrew)return {error:"Undo the withdrawal before reseeding the pools."};
  if(reseed&&[...r.keptGroups].some(g=>g.startsWith(id+"-group-")))return {error:"Unlock the kept pools before reseeding."};
  if(reseed&&(!Number.isInteger(count)||count<1||count>Math.floor(d.entries.length/3)))return {error:"Use at least three entries per new pool."};
  const updated=reseed?seedDivision(d,count,settings):d;
  const poolPlan=previewPlan(updated,settings,manual);
  return {state:replaceDivision(r,{...updated,poolPlan},!reseed&&!!d.poolPlan&&settings.advance===d.poolPlan.settings.advance)};
}

export function poolQualifiers(r:Rehearsal,d:Division,played=resultsFor(r)){
  const groups=r.draw.groups.filter(g=>g.division===d.id);
  const complete=groups.length>0&&groups.every(g=>g.games.every(m=>played.has(m.id)));
  if(!complete||!d.poolPlan)return null;
  const qualifiers:Qualifier[]=[],entries:string[]=[];
  groups.forEach((group,pool)=>eligibleStandings(group,played).slice(0,group.qualify).forEach((row,i)=>{
    qualifiers.push({pool,place:(i+1) as 1|2,points:i===0?pointsOf(row.entry,d.poolPlan!.settings):undefined});
    entries.push(row.entry.id);
  }));
  return {qualifiers,entries};
}

export function certifyPoolDraw(r:Rehearsal,id:string,seed:string):PlanChange {
  const d=r.draw.divisions.find(d=>d.id===id),original=d?.poolPlan;
  if(!d||!original||original.certified)return {error:"This draw is not ready to lock."};
  const table=poolQualifiers(r,d);
  if(!table)return {error:"Play all pool matches before locking the standings."};
  const {qualifiers,entries}=table, {mode}=original.settings;
  if(mode==="seeded"&&qualifiers.some(q=>q.place===1&&q.points===undefined))
    return {error:"Enter frozen points for each pool winner (0 if unranked), or choose Full Random."};
  let layout=original.layout;
  if(mode==="manual"){
    if(!original.manual)return {error:"Place the manual qualifier slots before locking the draw."};
    const issue=validateBracket(qualifiers,original.manual)[0];
    if(issue)return {error:issue};
  } else {
    const built=buildBracket(qualifiers,mode,seed);
    if(!built.layout)return {error:built.reason??"No valid draw was found."};
    layout=built.layout;
  }
  if(!layout)return {error:"No valid knockout layout to lock."};
  const poolPlan:PoolPlan={...original,layout,issue:undefined,certified:{seed,qualifiers,entries}};
  return {state:replaceDivision(r,{...d,poolPlan},true)};
}

export function rehearsePoolWithdrawal(r:Rehearsal,id:string,entry:string):PlanChange{
  const d=r.draw.divisions.find(d=>d.id===id),plan=d?.poolPlan;
  if(!d||!plan||!d.entries.some(e=>e.id===entry))return {error:"Choose an entry from this division."};
  if(plan.lateWithdrawal||plan.settings.withdrew)return {error:"This rehearsal supports one withdrawal per division. Undo it to test another."};
  if(plan.certified){
    if(!plan.certified.entries.includes(entry))return {error:"Only a certified qualifier can withdraw from the knockout."};
    if([...r.played].some(id=>{const g=r.draw.byId.get(id);return g?.division===d.id&&!g.group;}))
      return {error:"Rewind the knockout results before testing a walkover."};
    return {state:replaceDivision(r,{...d,poolPlan:{...plan,lateWithdrawal:entry}},true,true)};
  }
  const group=r.draw.groups.find(g=>g.division===id&&g.entries.some(e=>e.id===entry));
  const duringPools=!group?.games.every(g=>r.played.has(g.id));
  const settings={...plan.settings,withdrew:{id:entry,duringPools}};
  return {state:replaceDivision(r,{...d,poolPlan:previewPlan(d,settings,plan.manual)},true)};
}

export function startPoolBuilder(r:Rehearsal,id:string):PlanChange {
  const d=r.draw.divisions.find(d=>d.id===id&&d.format==="pools"&&d.groups.length);
  if(!d||divisionHasStarted(r,id))return {error:"Set up the pool draw before play starts."};
  const addPoints=(e:Division["entries"][number])=>r.fixture.entryMode?e:{...e,points:d.entries.length-e.seed+1};
  const scenario={...d,entries:d.entries.map(addPoints),groups:d.groups.map(g=>g.map(addPoints))};
  return {state:replaceDivision(r,{...scenario,poolPlan:previewPlan(scenario,poolDefaults(id))})};
}

export function changeTeamLineup(r:Rehearsal,division:string,entry:string,a:number,b:number):Rehearsal|null {
  const d=r.draw.divisions.find(d=>d.id===division&&d.unit==="teams"),team=d?.entries.find(e=>e.id===entry);
  if(!d||d.poolPlan?.certified||divisionHasStarted(r,division)||!team||!Number.isInteger(a)||!Number.isInteger(b)||a===b||a<0||b<0||a>=team.players.length||b>=team.players.length)return null;
  const players=[...team.players];[players[a],players[b]]=[players[b],players[a]];
  const update=(e:typeof team)=>e.id===entry?{...e,players}:e;
  return replaceDivision(r,{...d,entries:d.entries.map(update),groups:d.groups.map(g=>g.map(update))});
}

export function divisionHasStarted(r:Rehearsal,id:string){
  return r.draw.games.some(g=>g.division===id&&(r.played.has(g.id)||r.started?.has(g.id)));
}
export function setRehearsalMatchFormats(r:Rehearsal,id:string,formats:MatchFormats):PlanChange{
  const division=r.draw.divisions.find(d=>d.id===id);
  if(!division||division.unit==="teams")return {error:"Match formats aren’t available for this division."};
  if(divisionHasStarted(r,id)||division.poolPlan?.certified)return {error:"Match formats are locked once play starts or the draw is locked."};
  if(![1,3,5].includes(formats.pool)||![1,3,5].includes(formats.knockout))return {error:"Choose one game, best of three or best of five."};
  // The scoring format does not change opponents, fixture IDs or the court schedule.
  return {state:{...r,draw:makeDraw(r.draw.divisions.map(d=>d.id===id?{...d,matchFormats:formats}:d))}};
}
export function rehearsalMatchStatus(r:Rehearsal,id:string,results=resultsFor(r)){
  const game=r.draw.byId.get(id);
  if(!game||game.pendingDraw)return {error:"Lock the knockout draw first."} as const;
  if(game.team)return {error:"Use simulated results for team ties."} as const;
  const a=resolve(r.draw,game.a,results),b=resolve(r.draw,game.b,results);
  if(!a||!b||!isActive(game,results)||game.onlyIfBWon&&!results.has(game.onlyIfBWon))return {error:"Waiting for earlier results."} as const;
  if(!r.schedule.slots.has(game.id+".0"))return {error:"Assign a court before entering a score."} as const;
  return {game,a,b,previous:results.get(id)} as const;
}
export function startRehearsalMatch(r:Rehearsal,id:string):PlanChange {
  const lookup=rehearsalMatchStatus(r,id);
  if("error" in lookup)return {error:lookup.error!};
  if(lookup.previous)return {error:"This match already has a score."};
  if(r.started?.has(id))return {state:r};
  const slot=r.schedule.slots.get(id+".0")!;
  for(const played of r.started??[]){
    if(played===id||r.played.has(played))continue;
    const other=rehearsalMatchStatus(r,played);
    if("error" in other)continue;
    const otherSlot=r.schedule.slots.get(played+".0");
    if(otherSlot?.day===slot.day&&otherSlot.court===slot.court||[...other.a.players,...other.b.players].some(p=>lookup.a.players.includes(p)||lookup.b.players.includes(p)))
      return {error:"The court or a player is already in a match."};
  }
  return {state:{...r,started:new Set([...r.started??[],id])}};
}
export function scoreRehearsalMatch(r:Rehearsal,id:string,outcome:Outcome,reason=""):PlanChange {
  const lookup=rehearsalMatchStatus(r,id);
  if("error" in lookup)return {error:lookup.error!};
  const valid=parseOutcome(outcome,lookup.game.bestOf,lookup.game.gameRules);
  if(!valid)return {error:"Enter a completed score or choose the walkover winner."};
  if(lookup.previous&&!reason.trim())return {error:"Add a correction reason."};
  const d=r.draw.divisions.find(d=>d.id===lookup.game.division);
  if(lookup.game.group&&d?.poolPlan?.certified)return {error:"Pool scores are locked because the knockout draw is official."};
  const winner=outcomeWinner(valid)==="a"?lookup.a:lookup.b;
  if(lookup.previous&&lookup.previous.winner.id!==winner.id){
    const affected=new Set([id]);
    for(const game of r.draw.games)if(game.id!==id&&dependencies(r.draw,game).some(key=>affected.has(key))){
      if(r.played.has(game.id)||r.started?.has(game.id))return {error:"A dependent match has started. Undo that result first."};
      affected.add(game.id);
    }
  }
  return {state:{...r,manual:new Map([...r.manual??[],[id,valid]]),played:new Set([...r.played,id])}};
}
export function nextRound(r:Rehearsal,division:string) {
  const wave=readyWave(r.draw,division,resultsFor(r));
  return {state:wave.length?{...r,played:new Set([...r.played,...wave.map(g=>g.id)])}:r,count:wave.length};
}
export function simulateKnockout(r:Rehearsal,id:string,remaining=false){
  const d=r.draw.divisions.find(d=>d.id===id);
  const played=resultsFor(r);
  const wave=d&&(d.format!=="pools"||d.poolPlan?.certified)?readyWave(r.draw,id,played).filter(g=>!g.group):[];
  const projected=wave.length&&remaining?projection(r):undefined;
  const games=wave.length?(remaining?r.draw.games.filter(g=>g.division===id&&!g.group&&!g.pendingDraw&&!played.has(g.id)&&projected?.has(g.id)):wave):[];
  return {state:games.length?{...r,played:new Set([...r.played,...games.map(g=>g.id)])}:r,count:games.length,stage:games[0]?.stage,last:games.at(-1)?.id};
}
export function runAll(r:Rehearsal):Rehearsal {
  return {...r,played:new Set([...projection(r).keys()].filter(id=>!r.draw.byId.get(id)?.pendingDraw))};
}
export function replay(r:Rehearsal):Rehearsal {
  const locked=new Set(r.draw.divisions.filter(d=>d.poolPlan?.certified).map(d=>d.id));
  const played=new Set([...r.played].filter(id=>{const g=r.draw.byId.get(id);return !!g?.group&&locked.has(g.division);}));
  return {...r,played,manual:new Map([...r.manual??[]].filter(([id])=>played.has(id))),started:new Set([...r.started??[]].filter(id=>played.has(id)))};
}
export function forceUpset(r:Rehearsal,division:string):Rehearsal|null {
  const target=readyWave(r.draw,division,resultsFor(r))[0];
  if(!target||r.upset&&r.played.has(r.upset))return null;
  const model={...r,upset:target.id};
  return replaceSettings(model,model.settings);
}
export function withdraw(r:Rehearsal,entry:string):Rehearsal|null {
  if(r.draw.divisions.some(d=>d.poolPlan&&d.entries.some(e=>e.id===entry)))return null;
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
