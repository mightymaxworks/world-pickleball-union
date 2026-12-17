import { doubleEliminationMatches, type DoubleEliminationGame } from "./double-elimination.ts";
import { allSplit, protectedSeats, validateBracket, buildBracket, defaultPoolCount, lotOrder, openingByes, poolLabel, qualification, qualifierKey, seededRanks, seedPools, type Seat } from "../rehearsal/pool-draw.ts";
import { DEFAULT_POOL_SCORING, leagueStandings, type LeagueRow } from "./league.ts";
import { circleDraw, matchBestOf, lockedKnockout, outcomeWinner, outcomePoints, outcomeGames, gamesWon, type Match, type RunState } from "./round-robin.ts";
import { hasRecordedRallyPoint } from "./rally-score.ts";
import { groupPairKey } from "./group-edits.ts";

export const MIN_POOL_PAIRS=4, MAX_POOL_PAIRS=64;
export type LiveDrawMode="seeded"|"random"|"crossover";
export type LiveKnockout={
  doubleElimination?:DoubleEliminationGame[];
  seats:Seat[];entries:Record<string,number>;seedRanks?:Record<string,number>;
  receipt?:{mode:LiveDrawMode;drawSeed:string;seedingPoints?:Record<string,number>;manual?:true;byeRecipients:{slot:string;seed?:number}[]};
};
export type LivePools={
  groups:number[][];advance:1|2;seed:string;minutes?:number;
  poolOnly?:true;
  knockout?:LiveKnockout;
};
const entry=(state:RunState,i:number)=>({id:String(i),name:state.pairs[i].label,pair:i});
export type LivePoolRow=LeagueRow<ReturnType<typeof entry>>&{gameRecord:[number,number]};
export type LivePoolTable={name:string;rows:LivePoolRow[];played:number;total:number;complete:boolean;advances:number};
export const matchWinner=(m:Match)=>!m.outcome?null:m[outcomeWinner(m.outcome)];
export const poolName=(i:number)=>"Pool "+poolLabel(i);
export function poolMatches(groups:number[][]):Match[] {
  return groups.flatMap((g,pool)=>circleDraw(g.length,2).map(m=>({...m,id:"pool-"+pool+"-"+m.id,pool,a:g[m.a],b:g[m.b]})))
    .sort((a,b)=>a.round-b.round||a.pool-b.pool);
}
export const suggestedLivePoolCount=(size:number)=>Math.max(2,defaultPoolCount(size));
export const livePoolCounts=(size:number)=>Array.from({length:Math.max(0,Math.floor(size/2)-1)},(_,i)=>i+2)
  .filter(count=>Math.ceil(size/count)<=16);
export function startLivePools(size:number,seed:string,advance:1|2,count=suggestedLivePoolCount(size),poolOnly=false):LivePools {
  const ordered=seedPools(Array.from({length:size},(_,i)=>i),count,"pots",seed);
  return {groups:ordered,advance,seed,...(poolOnly?{poolOnly:true}:{})};
}
export function groupScoresLocked(state:RunState){
  return !!state.pools?.knockout||!!state.standaloneKnockout||state.matches.some(match=>match.outcome||match.officialReport||match.returnedOfficialReceipt||
    hasRecordedRallyPoint({doubles:state.entrantKind!=="singles",bestOf:matchBestOf(state,match),rules:match.gameRules},match.rally));
}
export function reviseLiveGroups(state:RunState,groups:number[][],seed:string,revision:number,poolOnly:boolean){
  const key=(m:Match)=>groupPairKey(String(m.a),String(m.b));
  const previous=new Map(state.matches.map(match=>[key(match),match]));
  const matches=poolMatches(groups).map((match,i)=>{
    const prior=previous.get(key(match));
    return prior?{...prior,pool:match.pool,round:match.round}:{...match,id:"regroup-"+revision+"-"+i};
  });
  const kept=new Set(matches.map(match=>match.id));
  if(state.matches.some(match=>(match.startedAt||match.finishedAt)&&!kept.has(match.id)))return null;
  return {...state,matches,pools:{...state.pools,groups,advance:state.pools?.advance??2,seed,...(poolOnly?{poolOnly:true as const}:{})}};
}
export function moveLivePool(state:RunState,from:number,to:number,pair:number,swap?:number):RunState|null {
  const p=state.pools;
  if(!p||p.knockout||state.matches.some(m=>m.outcome||m.startedAt)||from===to)return null;
  const a=p.groups[from],b=p.groups[to];
  if(!a?.includes(pair)||!b||swap===undefined&&(a.length<=2||b.length>=16)||
    swap!==undefined&&!b.includes(swap))return null;
  const groups=p.groups.map((g,i)=>i===from?swap===undefined?g.filter(i=>i!==pair):g.map(i=>i===pair?swap:i):
    i===to?swap===undefined?[...g,pair]:g.map(i=>i===swap?pair:i):g);
  return {...state,pools:{...p,groups,minutes:undefined},matches:poolMatches(groups)};
}
export function livePoolTables(state:RunState):LivePoolTable[] {
  const pools=state.pools;if(!pools)return [];
  return pools.groups.map((g,i)=>{
    const matches=state.matches.filter(m=>m.pool===i),played=matches.filter(m=>m.outcome),complete=matches.length>0&&played.length===matches.length;
    const entries=g.map(n=>entry(state,n));
    const gameRecords=new Map(g.map(n=>[n,[0,0] as [number,number]]));
    for(const match of played){
      const [a,b]=gamesWon(outcomeGames(match.outcome!));
      const left=gameRecords.get(match.a)!,right=gameRecords.get(match.b)!;
      left[0]+=a;left[1]+=b;
      right[0]+=b;right[1]+=a;
    }
    return {name:poolName(i),complete,played:played.length,total:matches.length,advances:pools.poolOnly?0:Math.min(g.length,pools.advance),
      rows:leagueStandings(entries,played.map(m=>{const [pointsA,pointsB]=outcomePoints(m.outcome!);return {a:String(m.a),b:String(m.b),winner:String(matchWinner(m)),pointsA,pointsB};}),
        {scoring:state.scoring??DEFAULT_POOL_SCORING,complete,totalPointTieBreak:!!state.matchFormats,lot:lotOrder(entries.map(e=>e.id),pools.seed+":"+i)}).map(row=>({...row,gameRecord:gameRecords.get(row.entry.pair)!}))};
  });
}
export function liveKnockoutQualifiers(state:RunState,tables=livePoolTables(state)){
  const p=state.pools;
  if(!p||p.poolOnly||!tables.length||tables.some(t=>!t.complete))return [];
  return qualification(p.groups.map(g=>g.length),p.advance).map(q=>({
    ...q,pair:tables[q.pool].rows[q.place-1].entry.pair,
  }));
}
export function checkLiveKnockout(state:RunState,mode:LiveDrawMode="random",input?:unknown,manualSeats?:unknown):{draw?:LiveKnockout;error?:string}{
  const p=state.pools;
  if(p?.knockout)return {draw:p.knockout};
  const ranked=liveKnockoutQualifiers(state);
  if(!p||ranked.length<2)return {error:"Finish all pool matches before locking the knockout draw."};
  const points:Record<string,number>={};
  if(mode==="seeded"){
    const unit=state.entrantKind==="singles"?"player":"pair";
    const winners=ranked.filter(q=>q.place===1);
    if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==winners.length)
      return {error:"Enter frozen seeding points for each pool winner (0 for an unranked "+unit+")."};
    const values=input as Record<string,unknown>;
    for(const q of winners){
      const id=state.pairs[q.pair].id, value=Object.hasOwn(values,id)?values[id]:undefined;
      if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0)
        return {error:"Enter valid frozen seeding points for each current pool winner (0 for an unranked "+unit+")."};
      points[qualifierKey(q)]=value;
    }
  }
  const qualifiers=ranked.map(q=>({...q,points:points[qualifierKey(q)]}));
  const drawSeed="knockout:"+p.seed;
  const result=buildBracket(qualifiers,mode,drawSeed);
  const base=result.layout?.seats;
  if(!base)return {error:result.reason??"No valid knockout draw could be created."};
  let seats=base;
  if(manualSeats!==undefined){
    if(mode==="crossover")return {error:"Choose a random draw mode to swap qualifiers."};
    if(!Array.isArray(manualSeats)||manualSeats.length!==base.length||manualSeats.some(key=>key!==null&&typeof key!=="string"))
      return {error:"Choose valid opening positions to swap."};
    const issue=validateBracket(qualifiers,manualSeats,mode==="seeded"?protectedSeats(qualifiers,drawSeed):undefined)[0];
    if(issue)return {error:issue};
    if(p.advance===2&&allSplit(qualifiers,base)&&!allSplit(qualifiers,manualSeats))
      return {error:"Keep qualifiers from each pool in opposite halves."};
    if(base.every(Boolean)&&base.length===p.groups.length*2&&p.advance===2&&manualSeats.some((key,i)=>i%2===0&&key.split(":")[1]===manualSeats[i+1].split(":")[1]))
      return {error:"Keep one pool winner and one runner-up in every opening match."};
    seats=manualSeats;
  }
  const seedRanks=mode==="seeded"?Object.fromEntries(seededRanks(qualifiers,drawSeed)):undefined;
  return {draw:{seats,entries:Object.fromEntries(ranked.map(q=>[qualifierKey(q),q.pair])),...(seedRanks?{seedRanks}:{}),
    receipt:{mode,drawSeed,...(manualSeats!==undefined?{manual:true as const}:{}),...(mode==="seeded"?{seedingPoints:points}:{}),
      byeRecipients:openingByes(seats).map(({qualifier:slot})=>({slot,seed:seedRanks?.[slot]}))}}};
}
export function canAdjustLiveKnockout(state:RunState){
  const draw=state.pools?.knockout;
  return !!draw?.receipt&&draw.receipt.mode!=="crossover"&&
    state.matches.every(m=>m.stage!=="knockout"||!(m.court||m.time||m.startedAt||m.finishedAt||m.outcome||m.official||m.rally));
}

export function reviewLiveKnockoutAdjustment(state:RunState,seats:unknown){
  const locked=state.pools?.knockout?.receipt;
  if(!state.pools||!locked||!canAdjustLiveKnockout(state))
    return {error:"Adjust the opening draw before scheduling or starting knockout matches."};
  const points=locked.mode==="seeded"?Object.fromEntries(liveKnockoutQualifiers(state).filter(q=>q.place===1)
    .map(q=>[state.pairs[q.pair].id,locked.seedingPoints?.[qualifierKey(q)]])):undefined;
  return checkLiveKnockout({...state,pools:{...state.pools,knockout:undefined}},locked.mode,points,seats);
}

export function liveKnockoutPreview(state:RunState){
  return checkLiveKnockout(state).draw??null;
}
// A full bracket has the same fixture IDs regardless of which qualifiers advance.
export function reservableKnockout(state:RunState):Match[]{
  const pools=state.pools;
  if(!pools||pools.poolOnly||pools.knockout)return [];
  const count=qualification(pools.groups.map(group=>group.length),pools.advance).length;
  if(count<2||(count&(count-1))!==0)return [];
  const existing=new Set(state.matches.map(match=>match.id));
  const matches:Match[]=[];
  for(let size=count,round=1;size>=2;size/=2,round++){
    for(let slot=0;slot<size/2;slot++){
      const id="knockout-"+round+"-"+slot;
      if(!existing.has(id))matches.push({id,a:-1,b:-1,round,stage:"knockout"});
    }
    if(size===2&&count>=4&&state.matchFormats?.thirdPlace&&!existing.has("knockout-third-place"))
      matches.push({id:"knockout-third-place",a:-1,b:-1,round,stage:"knockout",placement:"third-place"});
  }
  return matches;
}

export function scheduleParticipants(state:RunState,match:Match):number[]{
  if(match.stage==="knockout"&&(match.a<0||match.b<0))return state.pairs.map((_,i)=>i);
  return [match.a,match.b].filter(i=>i>=0);
}

export function knockoutMatches(state:RunState):Match[] {
  const draw=lockedKnockout(state);if(!draw)return [];
  if(draw.doubleElimination)return doubleEliminationMatches(draw.doubleElimination,state.matches);
  const previous=new Map(state.matches.filter(m=>m.stage==="knockout").map(m=>[m.id,m]));
  let field=draw.seats.map(key=>key?draw.entries[key]:null),round=1;
  function buildMatch(id:string,a:number,b:number,round:number,placement?:Match["placement"]):Match {
    const prior=previous.get(id);
    if(prior?.a===a&&prior?.b===b)return {...prior};
    return {id,a,b,round,stage:"knockout",...(placement?{placement}:{}),court:prior?.court,courtId:prior?.courtId,
      date:prior?.date,time:prior?.time,walkoverNotBefore:prior?.walkoverNotBefore};
  }
  const matches:Match[]=[];
  while(field.length>1){
    const next:(number|null)[]=[];
    for(let i=0;i<field.length;i+=2){
      const [a,b]=[field[i],field[i+1]];
      if(a===null||b===null){next.push(a??b);continue;}
      const id="knockout-"+round+"-"+i/2;
      const match=buildMatch(id,a,b,round);
      matches.push(match);next.push(matchWinner(match)??-1);
    }
    field=next;round++;
  }
  if(state.matchFormats?.thirdPlace&&draw.seats.length>=4){
    const finalistsRound=round-1;
    const semis=matches.filter(match=>match.round===finalistsRound-1);
    if(semis.length===2){
      const loser=(match:Match)=>!match.outcome?-1:match[outcomeWinner(match.outcome)==="a"?"b":"a"];
      const bronze=buildMatch("knockout-third-place",loser(semis[0]),loser(semis[1]),finalistsRound,"third-place");
      matches.splice(matches.length-1,0,bronze);
    }
  }
  return matches;
}
export const lastSlotEnd=(matches:Match[],minutes:number)=>{
  const starts=matches.flatMap(m=>m.time?[clockMinutes(m.time)]:[]);
  return starts.length?Math.max(...starts)+minutes:0;
};
export const clockMinutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
export const formatClock=(minutes:number)=>String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
