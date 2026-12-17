import type { DoubleEliminationGame } from "./double-elimination.ts";
import { defaultGameSettings, gameWon, startingScoreFor, type GameRules, type GameSettings, type StartingScorePlan } from "../events/starting-score.ts";
import { DEFAULT_POOL_SCORING, leagueStandings, type LeagueScoring, type LeagueRow } from "./league.ts";
import { lotOrder } from "../rehearsal/pool-draw.ts";
import type { RallyLog } from "./rally-score.ts";
import type { Entrant, EntrantKind } from "./entrant.ts";
import type { LiveKnockout, LivePools } from "./live-pools.ts";
export const MIN_PAIRS=3, MAX_PAIRS=16;
export const standingsRule="Match wins, then point difference from played games. Equal records share a place. Walkovers count as wins or losses but add no points.";
export type Pair=Entrant; // Compatibility name used by the existing Event Studio.
export type MatchFormat=1|3|5;
export const seriesLabel=(games:MatchFormat)=>games===1?"One game":games===3?"Best of three":"Best of five";
export const knockoutRuleLabels={
  "64":"Round of 64","32":"Round of 32","16":"Round of 16","8":"Quarterfinals","4":"Semifinals","2":"Final","third-place":"Third-place playoff",
} as const;
export type KnockoutRule=keyof typeof knockoutRuleLabels;
export type ScoreFormat={bestOf:MatchFormat;settings:GameSettings};
export type MatchFormats={pool:MatchFormat;knockout:MatchFormat;rules?:Partial<Record<"pool"|"knockout",GameSettings>>;rounds?:Partial<Record<KnockoutRule,ScoreFormat>>;thirdPlace?:true};
export type GameScore=[number,number];
export type Outcome={kind:"series";games:GameScore[]}|{kind:"score";a:number;b:number}|{kind:"walkover";winner:"a"|"b"};
export type OfficialAssignment={account:string;assignedBy:string;name:string};
export type OfficialReport={id:string;outcome:Outcome;name:string;at:string};
export const officialFlags=["running-late","player-missing","call-desk","rule-mismatch"] as const;
export type OfficialFlag=typeof officialFlags[number];
export const officialFlagLabel={"running-late":"Running late","player-missing":"Player missing","call-desk":"Help requested","rule-mismatch":"Scoring rules differ"} as const;
export type Match={id:string;round:number;a:number;b:number;court?:string;courtId?:string;date?:string;time?:string;startedAt?:string;finishedAt?:string;official?:OfficialAssignment;rally?:RallyLog;officialReport?:OfficialReport;acceptedOfficialReceipt?:string;returnedOfficialReceipt?:string;officialNote?:string;officialFlag?:{kind:OfficialFlag;at:string};estimatedFinishAt?:string;walkoverNotBefore?:{date:string;time:string};outcome?:Outcome;completedResult?:true;pool?:number;stage?:"knockout";bracketPhase?:DoubleEliminationGame["phase"];bracketNumber?:number;gameRules?:GameRules;bestOf?:MatchFormat;scoreException?:ScoreFormat;placement?:"third-place"};
export const canUpdateMatchRules=(match:Match)=>!match.startedAt&&!match.finishedAt&&!match.outcome&&!match.rally&&!match.officialReport&&!match.acceptedOfficialReceipt&&!match.returnedOfficialReceipt;
export const matchInPlay=(match:Match)=>!!match.startedAt&&!match.finishedAt&&!match.outcome;
export type RunState={completedResultsConfirmed?:true;startingScore?:StartingScorePlan;checkedIn:string[];pairs:Entrant[];entrantKind?:EntrantKind;matches:Match[];scoring?:LeagueScoring;scoringSeed?:string;matchFormats?:MatchFormats;matchFormatsOverride?:boolean;poolAdvance?:1|2;knockoutSeeding?:"seeded"|"random"|"crossover";pools?:LivePools;standaloneKnockout?:LiveKnockout;courtMinutes?:{play?:number;knockout?:number}};
export const emptyRun=():RunState=>({checkedIn:[],pairs:[],matches:[]});

export function circleDraw(count:number,minimum=MIN_PAIRS):Match[] {
  if(!Number.isInteger(count)||count<minimum||count>MAX_PAIRS)return [];
  let ring=Array.from({length:count+count%2},(_,i)=>i);
  const matches:Match[]=[];
  for(let round=1;round<ring.length;round++){
    for(let i=0;i<ring.length/2;i++){
      const a=ring[i],b=ring[ring.length-1-i];
      if(a<count&&b<count)matches.push({id:round+"-"+(i+1),round,a,b});
    }
    ring=[ring[0],ring[ring.length-1],...ring.slice(1,-1)];
  }
  return matches;
}

export function assignCourts(matches:Match[],start:unknown,minutes:unknown,courts:unknown,rest=0,courtLimit=8):Match[]|null {
  if(!matches.length||matches.some(m=>m.outcome||m.startedAt)||typeof start!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||
    typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<5||minutes>120||!Array.isArray(courts)||!courts.length||courts.length>courtLimit)return null;
  const labels=courts.map(x=>typeof x==="string"?x.trim():"");
  if(labels.some(x=>!x||x.length>30)||new Set(labels.map(x=>x.toLowerCase())).size!==labels.length)return null;
  let clock=Number(start.slice(0,2))*60+Number(start.slice(3)), lastRound=matches[0].round, court=0;
  const scheduled:Match[]=[];
  for(const m of matches){
    if(m.round!==lastRound||court===labels.length){clock+=minutes+(m.round!==lastRound?rest:0);court=0;lastRound=m.round;}
    if(clock+minutes>1440)return null;
    const time=String(Math.floor(clock/60)).padStart(2,"0")+":"+String(clock%60).padStart(2,"0");
    scheduled.push({...m,time,court:labels[court++]});
  }
  return scheduled;
}

export function validGame(a:unknown,b:unknown,rules?:GameRules):boolean {
  if(typeof a!=="number"||typeof b!=="number"||![a,b].every(n=>Number.isInteger(n)&&n>=0&&n<=99))return false;
  if(rules&&(a<rules.start[0]||b<rules.start[1]))return false;
  const hi=Math.max(a,b),lo=Math.min(a,b);
  return (!rules?.cap||hi<=rules.cap)&&gameWon(hi,lo,rules)&&!gameWon(hi-1,lo,rules);
}
export const outcomeGames=(o:Outcome)=>o.kind==="series"?o.games:o.kind==="score"?[[o.a,o.b] as GameScore]:[];
export function gamesWon(games:readonly GameScore[]):GameScore {
  return games.reduce<GameScore>((wins,[a,b])=>[wins[0]+Number(a>b),wins[1]+Number(b>a)],[0,0]);
}
export function outcomeWinner(o:Outcome):"a"|"b"{
  if(o.kind==="walkover")return o.winner;
  const [a,b]=gamesWon(outcomeGames(o));
  return a>b?"a":"b";
}
export function outcomePoints(o:Outcome):GameScore {
  return outcomeGames(o).reduce<GameScore>((sum,[a,b])=>[sum[0]+a,sum[1]+b],[0,0]);
}
export function outcomeText(o:Outcome){
  if(o.kind==="walkover")return "Walkover";
  const games=outcomeGames(o), won=gamesWon(games);
  return (o.kind==="series"?Math.max(...won)+"–"+Math.min(...won)+" in games · ":"")+games.map(g=>g.join("–")).join(", ");
}
export function parseOutcome(value:unknown,format:MatchFormat=1,rules?:GameRules):Outcome|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(v.kind==="walkover"&&(v.winner==="a"||v.winner==="b"))return {kind:"walkover",winner:v.winner};
  if(format===1)return v.kind==="score"&&validGame(v.a,v.b,rules)?{kind:"score",a:Number(v.a),b:Number(v.b)}:null;
  const required=Math.ceil(format/2);
  if(v.kind!=="series"||!Array.isArray(v.games)||v.games.length<required||v.games.length>format)return null;
  const games:GameScore[]=[];
  for(const game of v.games){
    if(!Array.isArray(game)||game.length!==2||!validGame(game[0],game[1],rules)||gamesWon(games).includes(required))return null;
    games.push([game[0],game[1]]);
  }
  return gamesWon(games).includes(required)?{kind:"series",games}:null;
}

export type Standing={pair:number;place:number;wins:number;losses:number;difference:number;pointsFor?:number;pointsAgainst?:number;played?:number;leaguePoints?:number;reason?:LeagueRow<{id:string}>["reason"]};
export function standings(pairCount:number,matches:Match[],scoring?:LeagueScoring,seed?:string):Standing[] {
  const entries=Array.from({length:pairCount},(_,i)=>({id:String(i),pair:i}));
  return leagueStandings(entries,matches.flatMap(({a,b,outcome:o})=>{
    if(!o)return [];
    const [pointsA,pointsB]=outcomePoints(o);
    return [{a:String(a),b:String(b),winner:String(outcomeWinner(o)==="a"?a:b),pointsA,pointsB}];
  }),{scoring,complete:matches.every(m=>m.outcome),resolveProvisional:true,fallback:"difference",
    lot:scoring?.countback&&seed?lotOrder(entries.map(e=>e.id),seed):undefined})
    .map(({entry,...row})=>({pair:entry.pair,...row}));
}

export type PublicPool={name:string;advances:number;rows:Standing[]};
export const lockedKnockout=(state:RunState)=>state.standaloneKnockout??state.pools?.knockout;
export function knockoutRuleKey(state:RunState,match:Match):KnockoutRule|undefined {
  if(match.stage!=="knockout"||match.bracketPhase)return undefined;
  if(match.placement)return match.placement;
  const draw=lockedKnockout(state);
  if(!draw)return undefined;
  const size=String(draw.seats.length/2**(match.round-1));
  return Object.hasOwn(knockoutRuleLabels,size)?size as KnockoutRule:undefined;
}
export function configuredMatchFormat(state:RunState,match:Match){
  const stage=match.stage==="knockout"?"knockout":"pool",key=knockoutRuleKey(state,match);
  const override=key?state.matchFormats?.rounds?.[key]:undefined;
  return {bestOf:override?.bestOf??state.matchFormats?.[stage]??1,settings:override?.settings??state.matchFormats?.rules?.[stage]};
}
export function fixtureScoringRules(state:RunState,match:Match){
  const {settings,bestOf}=configuredMatchFormat(state,match);
  const plan=state.startingScore;
  const a=state.pairs[match.a]?.pairKind,b=state.pairs[match.b]?.pairKind;
  const start=plan?(a&&b?startingScoreFor(plan,a,b):null):[0,0] as [number,number];
  const target=settings?.target??plan?.gameTo;
  return {bestOf,gameRules:target&&start?{...settings,target,start}:undefined};
}

export function fixtureUsesScoringRules(state:RunState,match:Match){
  const expected=fixtureScoringRules(state,match);
  const current={...defaultGameSettings,start:[0,0],...match.gameRules};
  const rules={...defaultGameSettings,start:[0,0],...expected.gameRules};
  return matchBestOf(state,match)===expected.bestOf&&current.mode===rules.mode&&current.target===rules.target&&
    current.margin===rules.margin&&current.cap===rules.cap&&current.start[0]===rules.start[0]&&current.start[1]===rules.start[1];
}
export function matchBestOf(state:RunState,match:Match){
  return match.scoreException?.bestOf??match.bestOf??configuredMatchFormat(state,match).bestOf;
}
export function publicRun(state:RunState,pools?:PublicPool[]) {
  const draw=lockedKnockout(state);
  const final=draw?state.matches.filter(m=>m.stage==="knockout"&&!m.placement).at(-1):undefined;
  const winner=final?.outcome&&final[outcomeWinner(final.outcome)];
  const scoring=state.scoring??(pools?DEFAULT_POOL_SCORING:undefined);
  return {pairs:state.pairs.map(p=>p.label),...(state.entrantKind==="singles"?{entrantKind:state.entrantKind}:{}),matches:state.matches.map(m=>({id:m.id,round:m.round,a:m.a,b:m.b,court:m.court,date:m.date,time:m.time,startedAt:m.startedAt,outcome:m.outcome,pool:m.pool,stage:m.stage,...(m.placement?{placement:m.placement}:{}),...(m.gameRules?{gameRules:m.gameRules}:{}),...(m.bracketPhase?{bracketPhase:m.bracketPhase,bracketNumber:m.bracketNumber}:{})})),standings:pools||state.standaloneKnockout?[]:standings(state.pairs.length,state.matches,state.scoring,state.scoringSeed),
    ...(scoring?{scoring}:{}),...(state.matchFormats?{totalPointTieBreak:true}:{}),...(draw?.doubleElimination?{format:"double-elimination" as const}:{}),...(draw?{bracket:{seats:draw.seats,entries:draw.entries,...(draw.seedRanks?{seedRanks:draw.seedRanks}:{})}}:{}),...(pools?{pools}:{}),
    ...(winner!==undefined&&final?{final:{winner,runnerUp:winner===final.a?final.b:final.a}}:{})};
}
export type PublicRun=ReturnType<typeof publicRun>;
