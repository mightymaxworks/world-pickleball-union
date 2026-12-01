import { buildBracket, defaultPoolCount, lotOrder, poolLabel, qualification, qualifierKey, seedPools, type Seat } from "../rehearsal/pool-draw.ts";
import { DEFAULT_POOL_SCORING, leagueStandings, type LeagueRow } from "./league.ts";
import { circleDraw, outcomeWinner, outcomePoints, type Match, type RunState } from "./round-robin.ts";

export const MIN_POOL_PAIRS=4, MAX_POOL_PAIRS=64;
export type LivePools={
  groups:number[][];advance:1|2;seed:string;minutes?:number;
  knockout?:{seats:Seat[];entries:Record<string,number>};
};
const entry=(state:RunState,i:number)=>({id:String(i),name:state.pairs[i].label,pair:i});
export type LivePoolRow=LeagueRow<ReturnType<typeof entry>>;
export type LivePoolTable={name:string;rows:LivePoolRow[];played:number;total:number;complete:boolean;advances:number};
export const matchWinner=(m:Match)=>!m.outcome?null:m[outcomeWinner(m.outcome)];
export const poolName=(i:number)=>"Pool "+poolLabel(i);
export function poolMatches(groups:number[][]):Match[] {
  return groups.flatMap((g,pool)=>circleDraw(g.length,2).map(m=>({...m,id:"pool-"+pool+"-"+m.id,pool,a:g[m.a],b:g[m.b]})))
    .sort((a,b)=>a.round-b.round||a.pool-b.pool);
}
export function startLivePools(size:number,seed:string,advance:1|2):LivePools {
  const ordered=seedPools(Array.from({length:size},(_,i)=>i),Math.max(2,defaultPoolCount(size)),"pots",seed);
  return {groups:ordered,advance,seed};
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
    return {name:poolName(i),complete,played:played.length,total:matches.length,advances:Math.min(g.length,pools.advance),
      rows:leagueStandings(entries,played.map(m=>{const [pointsA,pointsB]=outcomePoints(m.outcome!);return {a:String(m.a),b:String(m.b),winner:String(matchWinner(m)),pointsA,pointsB};}),
        {scoring:state.scoring??DEFAULT_POOL_SCORING,complete,totalPointTieBreak:!!state.matchFormats,lot:lotOrder(entries.map(e=>e.id),pools.seed+":"+i)})};
  });
}
export function liveKnockoutPreview(state:RunState) {
  const p=state.pools,tables=livePoolTables(state);
  if(!p||!tables.length||tables.some(t=>!t.complete))return null;
  if(p.knockout)return p.knockout;
  const qualifiers=qualification(p.groups.map(g=>g.length),p.advance);
  const result=buildBracket(qualifiers,"random","knockout:"+p.seed);
  if(!result.layout)return null;
  return {seats:result.layout.seats,entries:Object.fromEntries(qualifiers.map(q=>[qualifierKey(q),tables[q.pool].rows[q.place-1].entry.pair]))};
}
export function knockoutMatches(state:RunState):Match[] {
  const draw=state.pools?.knockout;if(!draw)return [];
  const previous=new Map(state.matches.filter(m=>m.stage==="knockout").map(m=>[m.id,m]));
  let field=draw.seats.map(key=>key?draw.entries[key]:null),round=1;
  const matches:Match[]=[];
  while(field.length>1){
    const next:(number|null)[]=[];
    for(let i=0;i<field.length;i+=2){
      const [a,b]=[field[i],field[i+1]];
      if(a===null||b===null){next.push(a??b);continue;}
      const id="knockout-"+round+"-"+i/2,prior=previous.get(id);
      const match:Match={id,round,a,b,stage:"knockout",court:prior?.court,time:prior?.time,
        outcome:prior?.a===a&&prior?.b===b?prior.outcome:undefined,startedAt:prior?.a===a&&prior?.b===b?prior.startedAt:undefined};
      matches.push(match);next.push(matchWinner(match)??-1);
    }
    field=next;round++;
  }
  return matches;
}
export const lastSlotEnd=(matches:Match[],minutes:number)=>{
  const starts=matches.flatMap(m=>m.time?[clockMinutes(m.time)]:[]);
  return starts.length?Math.max(...starts)+minutes:0;
};
export const clockMinutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
export const formatClock=(minutes:number)=>String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
