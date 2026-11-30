import { leagueStandings, type LeagueScoring, type LeagueRow } from "./league.ts";
import type { LivePools } from "./live-pools.ts";
export const MIN_PAIRS=3, MAX_PAIRS=16;
export const standingsRule="Match wins, then point difference from played games. Equal records share a place. Walkovers count as wins or losses but add no points.";
export type Pair={id:string;label:string};
export type Outcome={kind:"score";a:number;b:number}|{kind:"walkover";winner:"a"|"b"};
export type Match={id:string;round:number;a:number;b:number;court?:string;time?:string;startedAt?:string;outcome?:Outcome;pool?:number;stage?:"knockout"};
export type RunState={checkedIn:string[];pairs:Pair[];matches:Match[];scoring?:LeagueScoring;pools?:LivePools;courtMinutes?:{play?:number;knockout?:number}};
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

export function assignCourts(matches:Match[],start:unknown,minutes:unknown,courts:unknown):Match[]|null {
  if(!matches.length||matches.some(m=>m.outcome||m.startedAt)||typeof start!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||
    typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<5||minutes>120||!Array.isArray(courts)||!courts.length||courts.length>8)return null;
  const labels=courts.map(x=>typeof x==="string"?x.trim():"");
  if(labels.some(x=>!x||x.length>30)||new Set(labels.map(x=>x.toLowerCase())).size!==labels.length)return null;
  let clock=Number(start.slice(0,2))*60+Number(start.slice(3)), lastRound=matches[0].round, court=0;
  const scheduled:Match[]=[];
  for(const m of matches){
    if(m.round!==lastRound||court===labels.length){clock+=minutes;court=0;lastRound=m.round;}
    if(clock+minutes>1440)return null;
    const time=String(Math.floor(clock/60)).padStart(2,"0")+":"+String(clock%60).padStart(2,"0");
    scheduled.push({...m,time,court:labels[court++]});
  }
  return scheduled;
}

export function parseOutcome(value:unknown):Outcome|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(v.kind==="walkover"&&(v.winner==="a"||v.winner==="b"))return {kind:"walkover",winner:v.winner};
  if(v.kind!=="score"||typeof v.a!=="number"||typeof v.b!=="number"||![v.a,v.b].every(n=>Number.isInteger(n)&&n>=0&&n<=99))return null;
  const hi=Math.max(v.a,v.b),lo=Math.min(v.a,v.b);
  return hi===11&&lo<=9||hi>11&&hi-lo===2?{kind:"score",a:v.a,b:v.b}:null;
}

export type Standing={pair:number;place:number;wins:number;losses:number;difference:number;pointsFor?:number;pointsAgainst?:number;played?:number;leaguePoints?:number;reason?:LeagueRow<{id:string}>["reason"]};
export function standings(pairCount:number,matches:Match[],scoring?:LeagueScoring):Standing[] {
  return leagueStandings(Array.from({length:pairCount},(_,i)=>({id:String(i),pair:i})),matches.flatMap(({a,b,outcome:o})=>{
    if(!o)return [];
    const aWins=o.kind==="score"?o.a>o.b:o.winner==="a";
    return [{a:String(a),b:String(b),winner:String(aWins?a:b),pointsA:o.kind==="score"?o.a:0,pointsB:o.kind==="score"?o.b:0}];
  }),{scoring,complete:matches.every(m=>m.outcome),resolveProvisional:true,fallback:"difference"})
    .map(({entry,...row})=>({pair:entry.pair,...row}));
}

export type PublicPool={name:string;advances:number;rows:Standing[]};
export function publicRun(state:RunState,pools?:PublicPool[]) {
  const final=state.pools?.knockout?state.matches.filter(m=>m.stage==="knockout").at(-1):undefined;
  const winner=final?.outcome&&(final.outcome.kind==="walkover"?final[final.outcome.winner]:
    final.outcome.a>final.outcome.b?final.a:final.b);
  return {pairs:state.pairs.map(p=>p.label),matches:state.matches,standings:pools?[]:standings(state.pairs.length,state.matches,state.scoring),
    ...(state.scoring?{scoring:state.scoring}:{}),...(pools?{pools}:{}),
    ...(winner!==undefined&&final?{final:{winner,runnerUp:winner===final.a?final.b:final.a}}:{})};
}
export type PublicRun=ReturnType<typeof publicRun>;
