import {teamLineGameRules} from "./fixture.ts";
import type { TeamCorrection, TeamResultEdition } from "./publication.ts";
import { parseLeagueScoring, type LeagueScoring } from "../tournaments/league.ts";
import { readGroupEdit, sameGroups } from "../tournaments/group-edits.ts";
import { parseOutcome, type Outcome } from "../tournaments/round-robin.ts";
import { assignCourts, lineupIssues, lockLineups, manshiRules, newFixture, parseTeamRules, recordDecider, saveScore, seats, shiftFixtureCourts, startMatch, submitLineup, substitute, suggestLineup,
  verifyFixture, type FixtureState, type Lineup, type Player, type Rules, type Team } from "./fixture.ts";
import { advanceTournament, canSwapTeamOpening, swapTeamOpening, teamOpeningPositions, competitionPools, currentStage, fixtureWinner, defaultTeamFormat, defaultTeamNames, defaultTeamPoolCount, isTeamFormat, knockoutBracket, teamMaxGroupSize, newSeededTournament, reviseTeamGroups, standings, teamFieldIssue, teamGroupCounts, teamGroupScoresLocked, teamThirdPlaceAvailable, tournamentWinner, type TeamPoolCount,
  type TeamFormat, type Tournament, type TournamentFixture } from "./tournament.ts";

const labels=["Manshi","Summit","River","Hive","Metro","Horizon"] as const;
type Member=Player&{person:string;reserve?:boolean;manual?:true};
type Swap={side:Team;match:string;out:number;in:number;reason:string;status:"pending"|"approved"|"declined";note?:string};
type Registration={name:string;members:Member[];captain?:string;checkedIn:boolean;inviteDigest?:string};
type Stream={url:string;provider:string};
type Correction={fixture:string;slot:string;score:Outcome;reason:string;changesDraw:boolean;previousDraw:string[];proposedDraw:string[];blocked:boolean};
export type PrivateRun={version:1;eventDate:string;rules?:Rules;format?:TeamFormat;poolCount?:TeamPoolCount;thirdPlace?:true;scoring?:LeagueScoring;seedOrder?:string[];registration:Registration[];tournament?:Tournament;
  streams:Record<string,Stream>;publicTeamResult?:TeamResultEdition;teamCorrections?:TeamCorrection[];lineupDeadlines?:Record<string,string>;substitutions?:Record<string,Swap[]>;pending?:Correction;lastCorrection?:{reason:string;decision:"accepted"|"dismissed";note?:string}};
export type Command=Record<string,unknown>;
export type RosterPlayer={person:string;name:string;birthDate:string;gender:"men"|"women";manual?:true};
export type Actor={organiser:boolean;person:string;passport?:Omit<RosterPlayer,"person"|"manual">};
export class RunError extends Error {
  readonly status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
function check(value:unknown,status:number,message:string):asserts value{
  if(!value)throw new RunError(status,message);
}
const text=(v:unknown,limit=240)=>typeof v==="string"&&v.trim()&&v.trim().length<=limit?v.trim():undefined;
export function createPrivateRun(eventDate:string,rules=manshiRules(),format:TeamFormat=defaultTeamFormat,names?:string[],poolCount?:unknown,poolScoring?:unknown,thirdPlace?:unknown):PrivateRun{
  const field=readTeamField(names??labels,format);
  const count=readTeamPoolCount(poolCount,format,field.length);
  const scoring=readPoolScoring(poolScoring,format);
  const placement=readThirdPlace(thirdPlace,format,field.length);
  return {version:1,eventDate,rules,format,seedOrder:names,...(placement?{thirdPlace:true as const}:{}),...(scoring?{scoring}:{}),...(count!==defaultTeamPoolCount(format)?{poolCount:count}:{}),streams:{},
    registration:field.map(name=>({name,members:[],checkedIn:false}))};
}
function readThirdPlace(value:unknown,format:TeamFormat,teams:number){
  check(value===undefined||typeof value==="boolean",422,"Choose whether to play a third-place playoff.");
  check(value!==true||teamThirdPlaceAvailable(format,teams),422,"A third-place playoff needs a knockout draw with at least four teams.");
  return value===true;
}
function readPoolScoring(value:unknown,format:TeamFormat){
  if(value===undefined)return undefined;
  const scoring=parseLeagueScoring(value);
  check(format!=="single-elimination"&&scoring,422,"Choose valid points and countback for the pool stage.");
  return scoring;
}
function readTeamPoolCount(value:unknown,format:TeamFormat,teams:number):TeamPoolCount{
  if(value===undefined)return defaultTeamPoolCount(format,teams);
  check(format!=="pools-knockout"||teams<=16||value===4,422,"Choose four pools for 17 to 32 teams.");
  check(format!=="single-elimination"&&(value===2||value===4||value===1&&format==="round-robin"),422,"Choose a pool count for this competition format.");
  check(value!==2||teams>=4,422,"Two pools need at least four teams.");
  check(value!==4||teams>=8,422,"Four pools need at least eight teams.");
  return value;
}
const seedOrder=(s:PrivateRun)=>s.seedOrder??defaultTeamNames;
export function readTeamField(value:unknown,format:TeamFormat):string[]{
  check(Array.isArray(value),422,"Enter the teams in seed order.");
  const issue=teamFieldIssue(value,format);
  check(!issue,422,issue??"Check the team list.");
  return (value as string[]).map(name=>name.trim());
}
const ageOn=(birth:string,day:string)=>Number(day.slice(0,4))-Number(birth.slice(0,4))-Number(day.slice(5)<birth.slice(5));
function addMember(s:PrivateRun,team:Registration,rules:Rules,player:RosterPlayer){
  check(!s.registration.some(t=>t.members.some(m=>m.person===player.person)),409,"This player is already on a team.");
  check(team.members.length<rules.maxRoster,409,"This team roster is full.");
  const age=ageOn(player.birthDate,s.eventDate);
  check(age>=0&&age<=110,422,"Check the player’s date of birth.");
  check(rules.slots.some(slot=>age>=slot.minAge),422,"This player does not meet the age rule for any match line on the event date.");
  team.checkedIn=false;
  team.members.push({id:1+Math.max(0,...s.registration.flatMap(t=>t.members.map(p=>p.id))),
    person:player.person,name:player.name,age,gender:player.gender,...(player.manual?{manual:true}:{})});
}
function starterIssue(rules:Rules,team:Registration) {
  const starters={name:team.name,players:team.members.filter(p=>!p.reserve)};
  if(!suggestLineup(newFixture({...rules,minRoster:1},{a:starters,b:starters}),"a"))
    return team.name+" cannot fill every match without using reserves. Check age, category and appearance limits.";
}
const validCourt=(c:unknown,count:number):c is number=>typeof c==="number"&&Number.isInteger(c)&&c>=1&&c<=count;
export function courtStream(value:unknown):Stream|undefined{
  if(typeof value!=="string"||!value.trim()||value.length>2000)return;
  try{
    const url=new URL(value.trim());
    if(url.protocol!=="https:"||url.username||url.password||url.port)return;
    const host=url.hostname.toLowerCase();
    if(!host.includes(".")||host==="localhost"||/^(?:\d+\.){3}\d+$/.test(host)||host.endsWith(".local"))return;
    return {url:url.href,provider:host==="youtu.be"||host==="youtube.com"||host.endsWith(".youtube.com")?"YouTube":
      host==="twitch.tv"||host.endsWith(".twitch.tv")?"Twitch":host==="vimeo.com"||host.endsWith(".vimeo.com")?"Vimeo":"Other"};
  }catch{return;}
}
function lineup(value:unknown,rules:Rules):Lineup{
  check(value&&typeof value==="object"&&!Array.isArray(value),422,"Provide the match lineups.");
  const entries=Object.entries(value);
  check(entries.length===rules.slots.length&&rules.slots.every(slot=>{
    const ids=entries.find(([id])=>id===slot.id)?.[1];
    return Array.isArray(ids)&&ids.length===seats(slot)&&ids.every(id=>Number.isInteger(id)&&id>0);
  }),422,"Choose the required number of players for every match line.");
  return Object.fromEntries(entries) as Lineup;
}
function seededTeams(s:PrivateRun) {
  return seedOrder(s).map(name=>{
    const roster=s.registration.find(r=>r.name===name)!;
    return {name,players:roster.members.map(({id,name,age,gender})=>({id,name,age,gender}))};
  });
}
/** Store one copy of each roster, rather than copying it into up to 120 ties. */
export function serializePrivateRun(run:PrivateRun):string{
  const t=run.tournament;
  if(!t?.seedOrder)return JSON.stringify(run);
  const fixtures=t.fixtures.map(row=>({...row,state:{...row.state,sides:{
    a:{name:row.state.sides.a.name,players:[]},b:{name:row.state.sides.b.name,players:[]},
  }}}));
  return JSON.stringify({...run,compactTeamSides:true,tournament:{...t,fixtures}});
}
export function deserializePrivateRun(json:string):PrivateRun{
  const run=JSON.parse(json) as PrivateRun&{compactTeamSides?:boolean};
  if(run.compactTeamSides&&run.tournament){
    const rosters=new Map(run.tournament.seedOrder?.map(team=>[team.name,team]));
    for(const {state} of run.tournament.fixtures)for(const side of ["a","b"] as const){
      const roster=rosters.get(state.sides[side].name);
      if(!roster)throw Error("A saved team roster could not be found.");
      state.sides[side]=roster;
    }
    delete run.compactTeamSides;
  }
  return run;
}
const replace=(t:Tournament,f:TournamentFixture,state:FixtureState)=>({...t,fixtures:t.fixtures.map(row=>row.id===f.id?{...row,state}:row)});
const fixturePair=(f:TournamentFixture)=>[f.state.sides.a.name,f.state.sides.b.name];
function drawFor(t:Tournament){
  const pools=t.fixtures.filter(f=>f.stage==="pool");
  return advanceTournament({...t,fixtures:pools}).fixtures.filter(f=>f.stage!=="pool");
}
function poolCorrection(t:Tournament,f:TournamentFixture,slot:string,score:Outcome,reason:string){
  const changed=saveScore(f.state,slot,score,reason);
  check(changed,422,"The corrected score is not valid.");
  const verified=verifyFixture(changed);
  check(verified,422,"Corrected fixture could not be verified.");
  return replace(t,f,verified);
}
const pairKey=(f:TournamentFixture)=>fixturePair(f).join(" vs ");
const sideIds=(f:TournamentFixture,slot:string)=>["a","b"].flatMap(side=>f.state.submitted[side as Team]?.[slot]??[]);
const minute=(slot:FixtureState["courts"][string])=>slot.day*1440+slot.start;
/** Server-derived availability only; never decoded from an organiser command. */
export type TeamCourtAvailability={
  days:readonly {day:number;opening:number;closing:number}[];
  allows:(fixture:string,line:string,slot:FixtureState["courts"][string],players:readonly number[])=>boolean;
};
function scheduleFixture(t:Tournament,f:TournamentFixture,preferred?:number,availability?:TeamCourtAvailability):FixtureState {
  check(f.state.locked,409,"Lock both lineups first.");
  check(!f.state.started.length,409,"A started fixture already has its court times.");
  // This pilot reserves whole fixture windows in sequence. Matches inside a fixture can use several courts.
  const allocation=assignCourts(f.state);
  check(!allocation.unplaced.length,422,"Not all matches fit the court plan.");
  const bookings=t.fixtures.filter(row=>row!==f).flatMap(row=>Object.values(row.state.courts));
  const first=Math.max(540,...bookings.map(s=>minute(s)+s.minutes+f.state.rules.rest));
  const duration=Math.max(...Object.values(allocation.courts).map(slot=>slot.start+slot.minutes))-540;
  // Large fields must be able to use the whole venue, not reserve one tie at a time.
  // A chosen day is a hard boundary; the requested time is the earliest start.
  // Keep the original 2–16 team scheduler unchanged for stored events.
  if((t.seedOrder?.length??0)>16){
    const earlier=t.fixtures.filter(row=>row.stage!==f.stage).flatMap(row=>Object.values(row.state.courts));
    const baseline=availability?0:540;
    const stageStart=Math.max(baseline,...earlier.map(s=>minute(s)+s.minutes+f.state.rules.rest));
    const earliest=Math.max(stageStart,preferred??baseline);
    const lastDay=preferred===undefined?30:Math.floor(preferred/1440);
    const days=availability?.days??Array.from({length:31},(_,day)=>({day,opening:540,closing:1200}));
    const existing=availability?t.fixtures.filter(row=>row!==f).flatMap(row=>Object.entries(row.state.courts).map(([id,slot])=>({slot,players:sideIds(row,id)}))):[];
    for(const {day:d,opening:opens,closing} of days){
      if(d<Math.floor(earliest/1440)||d>lastDay)continue;
      const opening=Math.max(opens,earliest-d*1440);
      // Reserve each line independently. A whole-tie court rotation can leave
      // usable gaps on other courts, especially across many pool rounds.
      const courts:FixtureState["courts"]={};
      for(const [id,s] of Object.entries(allocation.courts)){
        let placed=false;
        const players=sideIds(f,id);
        for(let start=opening;start+s.minutes<=closing&&!placed;start+=availability?1:5){
          for(let court=1;court<=f.state.rules.courtCount;court++){
            const slot={...s,day:d,start,court};
            if(availability){
              if(!availability.allows(f.id,id,slot,players))continue;
              const a=minute(slot);
              const conflicts=({slot:other,players:others}:{slot:typeof slot;players:number[]})=>{
                const b=minute(other),rest=f.state.rules.rest;
                return slot.court===other.court&&a<b+other.minutes&&b<a+slot.minutes||
                  a<b+other.minutes+rest&&b<a+slot.minutes+rest&&players.some(p=>others.includes(p));
              };
              if(existing.some(conflicts)||Object.entries(courts).some(([other,booked])=>conflicts({slot:booked,players:sideIds(f,other)})))continue;
              courts[id]=slot;placed=true;break;
            }
            const candidate={...courts,[id]:slot};
            try{
              checkBookings(t,f,{...f.state,courts:candidate});
              Object.assign(courts,candidate);
              placed=true;break;
            }catch(err){if(!(err instanceof RunError)||err.status!==409)throw err;}
          }
        }
        if(!placed)break;
      }
      if(Object.keys(courts).length===Object.keys(allocation.courts).length)return availability?checkBookings(t,f,{...f.state,courts}):{...f.state,courts};
    }
    throw new RunError(422,"No conflict-free court window fits these lineups. Choose another day, start time or more courts.");
  }
  const day=Math.floor(first/1440), localStart=Math.max(540,first%1440);
  const anchor=preferred??(localStart+duration<=1200?day*1440+localStart:(day+1)*1440+540);
  check(anchor%1440+duration<=1200,422,"This fixture does not fit within the team tournament hours.");
  const courts=Object.fromEntries(Object.entries(allocation.courts).map(([id,s])=>[id,{
    ...s,day:Math.floor(anchor/1440),start:anchor%1440+s.start-540,
  }]));
  return checkBookings(t,f,{...f.state,courts});
}
function checkBookings(t:Tournament,f:TournamentFixture,state:FixtureState):FixtureState{
  const courts=state.courts;
  // Check the proposed offsets against all slots, including midnight boundary cases.
  const proposed={...f,state};
  const existing=[...t.fixtures.filter(row=>row!==f),proposed].flatMap(row=>Object.entries(row.state.courts).map(([id,s])=>({fixture:row,id,s})));
  for(const [id,slot] of Object.entries(courts))for(const other of existing){
    if(other.fixture===proposed&&other.id===id)continue;
    const a=minute(slot),b=minute(other.s),rest=f.state.rules.rest;
    const overlaps=a<b+other.s.minutes&&b<a+slot.minutes;
    const tooClose=a<b+other.s.minutes+rest&&b<a+slot.minutes+rest;
    check(!(slot.court===other.s.court&&overlaps)&&!(tooClose&&sideIds(proposed,id).some(p=>sideIds(other.fixture,other.id).includes(p))),409,"Court or player conflict across fixture windows.");
  }
  return proposed.state;
}

export function runCommand(current:PrivateRun,actor:Actor,cmd:Command,secretDigest?:string,recordedAt?:string,rosterPlayer?:RosterPlayer,availability?:TeamCourtAvailability):PrivateRun{
  const s=structuredClone(current);
  // Legacy fields retain their established scheduler and time bounds.
  if((s.tournament?.seedOrder?.length??0)<=16)availability=undefined;
  const action=cmd.action;
  const rules=s.rules??s.tournament?.rules??manshiRules();
  const team=s.registration.find(r=>r.name===cmd.team);
  const own=s.registration.find(r=>r.members.some(p=>p.person===actor.person));
  if(action==="join"){
    check(team&&secretDigest&&team.inviteDigest===secretDigest,404,"Team invitation not found.");
    check(!s.tournament,409,"Registration is locked.");
    check(actor.passport,422,"A verified Passport with birth date and gender is required.");
    check(!own,409,"This Passport is already registered.");
    addMember(s,team,rules,{person:actor.person,...actor.passport});
    return s;
  }
  if(action!=="submit-lineup"&&action!=="request-substitution")check(actor.organiser,403,"Only this event’s organiser can do that.");
  if(action==="stream"){
    check(validCourt(cmd.court,rules.courtCount),422,"Choose a court used by this team event.");
    if(cmd.url===null)delete s.streams[cmd.court];
    else{
      const stream=courtStream(cmd.url);
      check(stream,422,"Enter an HTTPS stream URL without credentials.");
      s.streams[cmd.court]=stream;
    }
    return s;
  }
  if(action==="configure"){
    check(!s.tournament,409,"The team draw is locked. Its rules cannot change.");
    const next=parseTeamRules(cmd.rules);
    check(cmd.format===undefined||isTeamFormat(cmd.format),422,"Choose a competition format.");
    const format=isTeamFormat(cmd.format)?cmd.format:s.format??defaultTeamFormat;
    check(next,422,"Review the match lines, roster size, appearance limit, rest and courts.");
    const names=readTeamField(cmd.teamNames??seedOrder(s),format);
    const count=readTeamPoolCount(cmd.poolCount===undefined&&format===s.format?s.poolCount:cmd.poolCount,format,names.length);
    const scoring=readPoolScoring(cmd.poolScoring===undefined&&format!=="single-elimination"?s.scoring:cmd.poolScoring,format);
    const placement=readThirdPlace(cmd.thirdPlace===undefined&&format===s.format?s.thirdPlace:cmd.thirdPlace,format,names.length);
    check(!s.registration.some(t=>t.members.length&&!names.includes(t.name)),409,"A team with registered players can’t be renamed or removed. Keep that team and change its seed instead.");
    s.registration=names.map(name=>s.registration.find(t=>t.name===name)??{name,members:[],checkedIn:false});
    s.seedOrder=names;
    check(!s.registration.some(t=>t.members.length>next.maxRoster),422,"A team already has more players than the new roster limit.");
    check(Object.keys(s.streams).every(key=>Number(key)<=next.courtCount),422,"Remove the stream from any courts you no longer want to use.");
    if(format!==(s.format??defaultTeamFormat)||JSON.stringify(next)!==JSON.stringify(parseTeamRules(rules)))for(const team of s.registration)team.checkedIn=false;
    s.rules=next;s.format=format;
    if(placement)s.thirdPlace=true;else delete s.thirdPlace;
    if(scoring)s.scoring=scoring;else delete s.scoring;
    if(count!==defaultTeamPoolCount(format))s.poolCount=count;else delete s.poolCount;
    return s;
  }
  if(!s.tournament){
    if(action==="invite"){
      check(team&&secretDigest,422,"Choose a team.");
      team.inviteDigest=secretDigest;
      return s;
    }
    if(action==="add-roster-player"){
      check(team&&rosterPlayer,422,"Choose a team and a player.");
      addMember(s,team,rules,rosterPlayer);return s;
    }
    if(action==="set-reserve"){
      const player=team?.members.find(m=>m.id===cmd.player);
      check(team&&player&&typeof cmd.reserve==="boolean",422,"Choose a roster player.");
      player.reserve=cmd.reserve;team.checkedIn=false;return s;
    }
    if(action==="remove-roster-player"){
      const player=team?.members.find(m=>m.id===cmd.player);
      check(team&&player,422,"Choose a roster player.");
      team.members=team.members.filter(m=>m.id!==player.id);
      if(team.captain===player.person)delete team.captain;
      team.checkedIn=false;return s;
    }
    if(action==="captain"){
      check(team&&team.members.some(p=>p.id===cmd.player&&!p.manual),422,"Choose a team player with a verified Passport.");
      team.captain=team.members.find(p=>p.id===cmd.player)!.person;
      return s;
    }
    if(action==="check-in"){
      check(team&&team.captain&&team.members.length>=rules.minRoster,422,"A checked-in team needs a captain and at least "+rules.minRoster+" players.");
      const issue=starterIssue(rules,team);check(!issue,422,issue??"Check the starting lineup.");
      team.checkedIn=true;
      return s;
    }
    if(action==="lock-registration"){
      check(s.registration.every(t=>t.checkedIn&&t.captain&&t.members.length>=rules.minRoster),409,"Check in all "+s.registration.length+" teams before locking registration.");
      const participants=seededTeams(s);
      for(const team of s.registration){
        const issue=starterIssue(rules,team);check(!issue,422,issue??"Check the starting lineup.");
      }
      s.tournament=newSeededTournament(participants,rules,s.format??defaultTeamFormat,s.poolCount,s.scoring,!!s.thirdPlace);
      for(const entry of s.registration)delete entry.inviteDigest;
      return s;
    }
    throw new RunError(409,"Lock registration before running fixtures.");
  }
  const t=s.tournament;
  if(action==="edit-groups"){
    check(!teamGroupScoresLocked(t),409,"Groups locked when the first score was saved.");
    const format=t.format??s.format??defaultTeamFormat,seeds=seededTeams(s);
    const counts=teamGroupCounts(format,seeds.length);
    const groups=readGroupEdit(cmd.groups,seeds.map(team=>team.name),counts,teamMaxGroupSize(seeds.length));
    check(groups,422,"Use each team once, with 2 to "+teamMaxGroupSize(seeds.length)+" teams per pool.");
    check(typeof cmd.revision==="number"&&cmd.basis===cmd.revision,409,"The draw changed. Reopen Edit groups to review the latest ties.");
    const scoring=readPoolScoring(cmd.poolScoring,format);
    if(scoring){s.scoring=scoring;t.scoring=scoring;}
    const current=competitionPools(format,t).map(pool=>standings(t,pool).map(row=>row.team.name));
    if(sameGroups(current,groups))return s;
    const count=counts.find(value=>value===groups.length)!;
    const byName=new Map(seeds.map(team=>[team.name,team]));
    const revised=reviseTeamGroups(t,groups.map(group=>group.map(name=>byName.get(name)!)),seeds,rules,count,cmd.revision+1);
    check(revised,409,"Keep the teams in any tie already in play together in one group.");
    s.tournament=revised.tournament;s.poolCount=count;
    if(s.lineupDeadlines)s.lineupDeadlines=Object.fromEntries(Object.entries(s.lineupDeadlines).filter(([id])=>revised.kept.has(id)));
    if(s.substitutions)s.substitutions=Object.fromEntries(Object.entries(s.substitutions).filter(([id])=>revised.kept.has(id)));
    return s;
  }
  if(action==="resolve-correction"){
    const pending=s.pending;
    check(pending,409,"There is no correction to review.");
    const note=text(cmd.note);
    check(note,422,"Record a review note.");
    if(cmd.accept===false){s.lastCorrection={reason:pending.reason,decision:"dismissed",note};delete s.pending;return s;}
    check(cmd.accept===true,422,"Choose whether to accept or dismiss the correction.");
    check(!pending.blocked,409,"Knockout play has started. This correction would change the draw and needs a separate decision.");
    const match=t.fixtures.find(f=>f.id===pending.fixture)!;
    const result=poolCorrection(t,match,pending.slot,pending.score,pending.reason);
    if(pending.changesDraw){
      const nextDraw=drawFor(result);
      for(const prior of t.fixtures.filter(f=>f.stage!=="pool")){
        if(nextDraw.some(f=>f.id===prior.id&&pairKey(f)===pairKey(prior)))continue;
        if(s.lineupDeadlines)delete s.lineupDeadlines[prior.id];
        if(s.substitutions)delete s.substitutions[prior.id];
      }
    }
    s.tournament=pending.changesDraw?{...result,fixtures:[...result.fixtures.filter(f=>f.stage==="pool"),
      ...drawFor(result).map(proposed=>t.fixtures.find(existing=>existing.id===proposed.id&&pairKey(existing)===pairKey(proposed))??proposed)]}:result;
    (s.teamCorrections??=[]).push({fixture:match.id,match:pending.slot,previous:match.state.scores[pending.slot],outcome:pending.score,reason:pending.reason,note});
    s.lastCorrection={reason:pending.reason,decision:"accepted",note};delete s.pending;
    return s;
  }
  check(!s.pending,409,"Resolve the pending score correction first.");
  if(action==="swap-opening-qualifiers"){
    const first=text(cmd.first),second=text(cmd.second);
    check(cmd.confirmed===true&&first&&second,422,"Review and confirm two opening qualifier positions.");
    const fixtures=[first,second].map(position=>position.split(":")[0]);
    check(fixtures.every(id=>!s.lineupDeadlines?.[id]&&!s.substitutions?.[id]?.length),409,"Remove the affected lineup setup before changing the draw.");
    const updated=swapTeamOpening(t,first,second);
    check(updated,422,"Keep pool winners and runners-up in their roles, and qualifiers from each pool in opposite halves. Swap before lineups or bookings.");
    s.tournament=updated;return s;
  }
  if(action==="advance"){
    const next=advanceTournament(t);
    check(next!==t,409,"Verify every fixture in this stage before advancing.");
    s.tournament=next;return s;
  }
  const found=t.fixtures.find(row=>row.id===cmd.fixture);
  check(found,404,"Fixture not found.");
  const f=found;
  const side:Team|undefined=own?.name===f.state.sides.a.name?"a":own?.name===f.state.sides.b.name?"b":undefined;
  if(action==="submit-lineup"||action==="request-substitution")
    check(side&&own?.captain===actor.person,403,"Only the captain of this team can submit a lineup or request a substitution.");
  const slot=f.state.rules.slots.find(m=>m.id===cmd.match);
  if(action==="correct-score"&&f.stage==="pool"&&currentStage(t)!=="pool"){
    check(slot&&f.state.verified,409,"Only a verified pool score can enter this review.");
    const reason=text(cmd.reason), score=parseOutcome(cmd.outcome,slot.bestOf,teamLineGameRules(slot));
    check(reason&&score,422,"Provide a valid score and correction reason.");
    const revised=poolCorrection(t,f,slot.id,score,reason);
    const firstRound=t.plan?.[0]?.stage??"semi";
    const previousDraw=t.fixtures.filter(row=>row.stage===firstRound).map(pairKey),proposedDraw=drawFor(revised).map(pairKey);
    const changesDraw=previousDraw.join("|")!==proposedDraw.join("|");
    s.pending={fixture:f.id,slot:slot.id,score,reason,previousDraw,proposedDraw,changesDraw,
      blocked:changesDraw&&t.fixtures.some(row=>row.stage!=="pool"&&row.state.started.length>0)};
    return s;
  }
  check(f.stage===currentStage(t),409,"This stage is locked.");
  let next:FixtureState|undefined;
  const matches=s.substitutions?.[f.id]??[];
  const teamFor=(side:Team)=>s.registration.find(team=>team.name===f.state.sides[side].name)!;
  function proposedSwap(request:Swap){
    const previous=f.state.submitted[request.side];
    const picks=previous?.[request.match];
    check(picks&&f.state.locked&&!f.state.verified&&picks.includes(request.out)&&!f.state.started.includes(request.match)&&
      !f.state.scores[request.match],409,"This match has started, is complete, or its lineup has changed.");
    check(teamFor(request.side).members.some(p=>p.id===request.in&&p.reserve),422,"Choose a nominated reserve from this team.");
    const replacement={...previous,[request.match]:picks.map(id=>id===request.out?request.in:id)};
    const issues=lineupIssues(f.state,request.side,replacement);
    check(!issues.length,422,issues[0]??"This reserve does not fit the match rules.");
    const revised=substitute({...f.state,courts:{}},request.side,request.match,replacement,request.reason);
    check(revised,422,"The proposed replacement is not eligible.");
    return checkBookings(t,f,{...revised,courts:f.state.courts});
  }
  function recordSwap(request:Swap){
    (s.substitutions??={})[f.id]=[...matches.filter(x=>x.side!==request.side||x.match!==request.match),request];
  }
  switch(action){
    case "set-lineup-deadline": {
      check(!f.state.locked,409,"Lineups are already locked.");
      const due=cmd.deadline;
      const now=Date.parse(recordedAt??new Date().toISOString());
      if(due===null){delete (s.lineupDeadlines??={})[f.id];return s;}
      check(typeof due==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(due)&&Date.parse(due)>now&&new Date(due).toISOString()===due,
        422,"Choose a future lineup deadline.");
      (s.lineupDeadlines??={})[f.id]=due;return s;
    }
    case "submit-lineup": {
      const due=s.lineupDeadlines?.[f.id];
      check(!due||Date.parse(recordedAt??new Date().toISOString())<Date.parse(due),409,"The lineup deadline has passed. Ask the organiser to reopen submissions.");
      const entries=lineup(cmd.lineup,f.state.rules);
      const reserves=new Set(teamFor(side!).members.filter(p=>p.reserve).map(p=>p.id));
      check(!Object.values(entries).flat().some(id=>reserves.has(id)),422,"Starting lineups cannot include nominated reserves.");
      const issues=lineupIssues(f.state,side!,entries);
      check(!issues.length,422,issues[0]);
      next=submitLineup(f.state,side!,entries);break;
    }
    case "lock-lineups":next=lockLineups(f.state);break;
    case "schedule": {
      let preferred:number|undefined;
      if(cmd.day!==undefined||cmd.start!==undefined){
        const {day,start}=cmd;
        check(typeof day==="number"&&Number.isInteger(day)&&day>=0&&day<=30&&
          typeof start==="number"&&Number.isInteger(start)&&start>=(availability?0:540)&&start<(availability?1440:1200),422,"Choose a day and a start within the team tournament hours.");
        preferred=day*1440+start;
      }
      next=scheduleFixture(t,f,preferred,availability);break;
    }
    case "request-substitution": {
      const reason=text(cmd.reason);
      check(slot&&side&&reason&&typeof cmd.outPlayer==="number"&&typeof cmd.reserve==="number",422,"Choose the match, player, reserve and reason.");
      check(!matches.some(x=>x.match===slot.id&&x.side===side&&x.status==="pending"),409,"A request for this match is already waiting for review.");
      const request:Swap={side,match:slot.id,out:cmd.outPlayer,in:cmd.reserve,reason,status:"pending"};
      proposedSwap(request);
      recordSwap(request);return s;
    }
    case "review-substitution": {
      const request=matches.find(x=>x.match===slot?.id&&x.side===cmd.side&&x.status==="pending");
      const note=text(cmd.note);
      check(request,409,"No substitution request is waiting for review.");
      check(typeof cmd.approve==="boolean"&&note,422,"Choose a decision and record a review note.");
      const updated=cmd.approve?proposedSwap(request):f.state;
      recordSwap({...request,status:cmd.approve?"approved":"declined",note});
      next={...updated,log:[...updated.log,(cmd.approve?"Approved":"Declined")+" substitution · "+note]};break;
    }
    case "substitute": {
      check(slot&&(cmd.side==="a"||cmd.side==="b")&&text(cmd.reason),422,"Choose a match and side, and record a substitution reason.");
      // Reuse the lineup validator, then keep the reserved court times if still conflict-free.
      check(!matches.some(x=>x.match===slot.id&&x.side===cmd.side&&x.status==="pending"),409,"Review the pending substitution first.");
      const entries=lineup(cmd.lineup,f.state.rules);
      const side=cmd.side;
      const introduced=entries[slot.id].filter(id=>!f.state.submitted[side]?.[slot.id]?.includes(id));
      check(!teamFor(side).members.some(p=>p.reserve&&introduced.includes(p.id)),422,"Approve a captain’s request to bring in a nominated reserve.");
      const revised=substitute({...f.state,courts:{}},side,slot.id,entries,text(cmd.reason)!);
      if(revised)next=checkBookings(t,f,{...revised,courts:f.state.courts});
      break;
    }
    case "move-match": {
      const old=slot&&f.state.courts[slot.id];
      check(slot&&old&&!f.state.started.includes(slot.id)&&!f.state.scores[slot.id],409,"Only a scheduled match that has not started can move.");
      const {court,day,start}=cmd;
      check(validCourt(court,f.state.rules.courtCount)&&typeof day==="number"&&Number.isInteger(day)&&day>=0&&day<=30&&
        typeof start==="number"&&Number.isInteger(start)&&start>=(availability?0:540)&&start+old.minutes<=(availability?1440:1200),422,"Choose a court and a time within the team tournament hours.");
      next=checkBookings(t,f,{...f.state,courts:{...f.state.courts,[slot.id]:{...old,court,day,start}}});
      break;
    }
    case "shift-court": {
      const shifted=shiftFixtureCourts(f.state,slot?.id??"",Number.isInteger(cmd.delay)?Number(cmd.delay):NaN,availability?1440:1200);
      if(!shifted.ok)throw new RunError(shifted.status,shifted.error);
      next=checkBookings(t,f,{...f.state,courts:shifted.courts});
      break;
    }
    case "clear-schedule":
      check(!f.state.started.length,409,"A started fixture cannot be cleared.");
      next={...f.state,courts:{}};break;
    case "start":
      check(slot,422,"Choose a match.");
      check(!matches.some(x=>x.match===slot.id&&x.status==="pending"),409,"Review the pending substitution before starting this match.");
      // Shared-court service checks actual on-court players, active courts and rest
      // for each start, including across divisions. Small legacy and unclocked
      // private runs retain the original single-active-tie rule.
      if(!recordedAt||s.registration.length<=16)
        check(!t.fixtures.some(row=>row.id!==f.id&&row.state.started.some(id=>!row.state.scores[id]&&!row.state.finishedAt?.[id])),409,"Finish the active fixture before starting another.");
      next=startMatch(f.state,slot.id);break;
    case "score":
    case "correct-score": {
      check(slot,422,"Choose a match.");
      check(action==="correct-score"?!!f.state.scores[slot.id]:!f.state.scores[slot.id],409,"Use correction when replacing a saved score.");
      const reason=action==="correct-score"?text(cmd.reason):undefined;
      check(action!=="correct-score"||reason,422,"Record a correction reason.");
      const official=f.state.officiating?.[slot.id];
      const report=official?.report;
      check(!official?.rally?.device,409,"Release the scorer device before entering a desk score.");
      check(report?cmd.officialReceipt===report.id:cmd.officialReceipt===undefined,409,"Review or return the current referee report first.");
      const outcome=parseOutcome(report?.outcome??cmd.outcome,slot.bestOf,teamLineGameRules(slot));
      check(outcome,422,"Enter a valid match score.");
      next=saveScore(f.state,slot.id,outcome,reason);
      if(next&&reason&&f.state.scores[slot.id])(s.teamCorrections??=[]).push({fixture:f.id,match:slot.id,previous:f.state.scores[slot.id],outcome,reason});
      if(next&&recordedAt&&action==="score"&&outcome.kind!=="walkover")
        next.finishedAt={...next.finishedAt,[slot.id]:next.finishedAt?.[slot.id]??recordedAt};
      if(next&&report&&official){
        official.accepted=report.id;
        delete official.report;
        delete official.rally;
        delete official.flag;
        delete official.note;
      }
      break;
    }
    case "record-decider": {
      const outcome=parseOutcome(cmd.outcome,1);
      check(outcome&&outcome.kind==="score",422,"Enter the score of the deciding game.");
      const reason=text(cmd.reason);
      check(!f.state.decider||reason,422,"Record a reason for this correction.");
      next=recordDecider(f.state,outcome,reason);
      check(next,409,"A deciding score is only needed after all lines are scored and the tie is level.");
      if(reason&&f.state.decider)(s.teamCorrections??=[]).push({fixture:f.id,match:"decider",previous:f.state.decider,outcome,reason});
      break;
    }
    case "verify":next=verifyFixture(f.state);break;
    default:throw new RunError(400,"Unknown tournament command.");
  }
  check(next,409,"This fixture is not ready for that action.");
  s.tournament=replace(t,f,next);
  return s;
}

export function privateView(s:PrivateRun,actor:Actor){
  const own=s.registration.find(r=>r.members.some(p=>p.person===actor.person));
  check(actor.organiser||own,404,"Private tournament not found.");
  const t=s.tournament;
  const format=t?.format??s.format??defaultTeamFormat;
  return {
    eventDate:s.eventDate,format,thirdPlace:!!(t?.thirdPlace??s.thirdPlace),poolCount:s.poolCount??defaultTeamPoolCount(format),groupsLocked:t?teamGroupScoresLocked(t):false,scoring:s.scoring,rules:s.rules??t?.rules??manshiRules(),phase:t?currentStage(t):"registration" as const,champion:t?tournamentWinner(t)?.name:undefined,
    viewer:own?{team:own.name,captain:own.captain===actor.person}:undefined,
    teams:seedOrder(s).map((entry,index)=>{
      const {name,members,captain,checkedIn}=s.registration.find(t=>t.name===entry)!;
      return {name,seed:index+1,registered:members.length,checkedIn,
      ...(actor.organiser||own?.name===name?{members:members.map(({person,...p})=>({...p,captain:person===captain}))}:{})
    };}),
    fixtures:t?.fixtures.map(f=>{
      const {state}=f;
      const side:Team|undefined=own?.name===state.sides.a.name?"a":own?.name===state.sides.b.name?"b":undefined;
      const ownLineup=side&&state.submitted[side];
      return {id:f.id,stage:f.stage,label:f.label,placement:f.placement,teams:fixturePair(f),slots:state.rules.slots,verified:state.verified,winner:fixtureWinner(state)?.name,scores:state.scores,decider:state.decider,
        courts:state.courts,started:state.started,lineupsLocked:state.locked,deadline:s.lineupDeadlines?.[f.id],
        substitutions:(s.substitutions?.[f.id]??[]).filter(p=>actor.organiser||side===p.side),
        ...(actor.organiser||state.locked?{lineups:state.submitted}:ownLineup&&side?{lineups:{[side]:ownLineup}}:{}),
        ...(actor.organiser?{history:state.log,officials:Object.fromEntries(Object.entries(state.officiating??{}).map(([id,o])=>[id,{
          name:o.assigned?.name,report:o.report,held:!!o.rally?.device,flag:o.flag,
        }]))}:{})};
    }),
    poolLabels:t?Object.fromEntries(competitionPools(format,t).flatMap(pool=>(t.groups[pool]??[]).map((team,index)=>[team.name,pool+(index+1)]))):undefined,
    standings:t?Object.fromEntries(competitionPools(format,t).map(p=>[p,standings(t,p).map(({team,...row})=>({team:team.name,...row}))])):undefined,
    openingPositions:actor.organiser&&t&&!s.pending&&canSwapTeamOpening(t)?teamOpeningPositions(t):undefined,
    bracket:t?knockoutBracket(t).map(({fixture,...node})=>({...node,fixture:fixture?.id})):undefined,
    ...(actor.organiser?{streams:s.streams,pending:s.pending,lastCorrection:s.lastCorrection}:{})
  };
}
