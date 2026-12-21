import type { GameRules } from "../events/starting-score.ts";
import { outcomeGames, outcomeWinner, gamesWon, type MatchFormat, type MatchFormats, type Outcome } from "../tournaments/round-robin.ts";
import { DEFAULT_POOL_SCORING, leagueStandings, type LeagueScoring, type LeagueRow } from "../tournaments/league.ts";
import { drawFormats, type DrawFormat } from "../events/competition.ts";
import { lotOrder, poolLabel, seedOrder } from "./pool-draw.ts";
import type { PoolPlan } from "./pool-plan.ts";

export type Format=DrawFormat;
export type Entry={id:string;name:string;players:number[];seed:number;points?:number};
export type Division={id:string;name:string;format:Format;unit:"singles"|"doubles"|"teams";entries:Entry[];groups:Entry[][];requiredDay?:number;teamLines?:3|5;poolSize?:number;poolPlan?:PoolPlan;leagueScoring?:LeagueScoring;matchFormats?:MatchFormats};
export type Source={type:"entry";id:string}|{type:"winner"|"loser";id:string}|{type:"qualifier";id:string;position:number};
export type Game={id:string;number:number;division:string;stage:string;round:number;a:Source;b:Source;group?:string;onlyIfBWon?:string;team:boolean;teamLines?:3|5;pendingDraw?:boolean;poolFeeds?:string[];lateWithdrawal?:string;bestOf?:MatchFormat;gameRules?:GameRules};
export type Group={id:string;name:string;division:string;entries:Entry[];qualify:number;games:Game[];tieLot?:string;ineligible?:string;scoring?:LeagueScoring;totalPointTieBreak?:boolean};
export type Draw={divisions:Division[];games:Game[];groups:Group[];byId:Map<string,Game>;groupById:Map<string,Group>;entries:Map<string,Entry>};
export type Result={a:Entry;b:Entry;winner:Entry;loser:Entry;scores:[number,number][];walkover?:boolean};
export type Standing=LeagueRow<Entry>;
export type GroupEdit={division:string;entry:string;group:number;swap?:string};
export type SeedEdit={division:string;a:string;b:string};
export const formatLabels=drawFormats;
const source=(entry:Entry):Source=>({type:"entry",id:entry.id});
const winner=(id:string):Source=>({type:"winner",id});
const loser=(id:string):Source=>({type:"loser",id});
export const gameLines=(game:Game)=>game.team?game.teamLines??3:1;
export const slotId=(game:Game,line:number)=>game.id+"."+line;
export function playersOnLine(entry:Entry,line:number,team:boolean) {return team?entry.players.slice(line*2,line*2+2):entry.players;}

export function editGroup(d:Division,edit:GroupEdit):Division|null {
  const from=d.groups.findIndex(g=>g.some(e=>e.id===edit.entry));
  const origin=d.groups[from],target=d.groups[edit.group];
  if(from<0||from===edit.group||!target)return null;
  const entrant=origin.find(e=>e.id===edit.entry)!;
  const other=target.find(e=>e.id===edit.swap);
  if(edit.swap&&!other||!other&&(origin.length<=2||target.length>=16))return null;
  return {...d,groups:d.groups.map((g,i)=>i===from?(other?g.map(e=>e===entrant?other:e):g.filter(e=>e!==entrant)):
    i===edit.group?(other?g.map(e=>e===other?entrant:e):[...g,entrant]):g)};
}
export function swapSeeds(d:Division,edit:SeedEdit):Division|null {
  const a=d.entries.find(e=>e.id===edit.a),b=d.entries.find(e=>e.id===edit.b);
  if(!a||!b||a===b)return null;
  const swap=(e:Entry)=>e.id===a.id?{...e,seed:b.seed}:e.id===b.id?{...e,seed:a.seed}:e;
  return {...d,entries:d.entries.map(swap),groups:d.groups.map(g=>g.map(swap))};
}

type Seat=Source|undefined;
function slots(entrants:Source[]) {
  const size=2**Math.ceil(Math.log2(Math.max(1,entrants.length)));
  return seedOrder(size).map(n=>entrants[n-1]);
}

export function makeDraw(divisions:Division[]):Draw {
  const games:Game[]=[],groups:Group[]=[];
  const all=new Map(divisions.flatMap(d=>d.entries.map(e=>[e.id,e] as const)));
  for(const d of divisions) {
    // Never generate fixed-pair/knockout games for a rotation division.
    if(d.format==="rotational-doubles")continue;
    let number=0;
    function game(stage:string,round:number,a:Source,b:Source,group?:string,onlyIfBWon?:string,fixtureKey?:string):Game {
      number++;
      const format=group||d.format==="round-robin"?"pool":"knockout",rules=d.matchFormats?.rules?.[format];
      const m:Game={bestOf:d.matchFormats?.[format],gameRules:rules?{...rules,start:[0,0]}:undefined,id:fixtureKey??d.id+"-match-"+number,number,division:d.id,stage,round,a,b,group,onlyIfBWon,team:d.unit==="teams",teamLines:d.teamLines};
      games.push(m);return m;
    }
    function play(stage:string,round:number,a?:Seat,b?:Seat,ifB?:string):{win:Seat;lose:Seat;match?:Game} {
      if(!a||!b)return {win:a??b,lose:undefined};
      const match=game(stage,round,a,b,undefined,ifB);
      return {win:winner(match.id),lose:loser(match.id),match};
    }
    function pair(stage:string,round:number,seats:Seat[]) {
      return Array.from({length:Math.floor(seats.length/2)},(_,i)=>play(stage,round,seats[2*i],seats[2*i+1]));
    }
    if(d.groups.length) {
      const qualifiers:Source[]=[], poolFeeds:string[]=[];
      const plan=d.poolPlan;
      d.groups.forEach((entrants,index)=>{
        const id=d.id+"-group-"+index, name="Group "+poolLabel(index);
        const withdrew=plan?.settings.withdrew;
        const entries=withdrew?.duringPools?entrants.filter(e=>e.id!==withdrew.id):entrants;
        const count=entrants.filter(e=>e.id!==withdrew?.id).length;
        const group:Group={id,name,division:d.id,entries,qualify:d.format==="pools"?(plan?Math.min(count,plan.settings.advance):2):0,games:[],
          tieLot:plan?plan.settings.seed+":"+id:undefined,ineligible:withdrew?.id,scoring:d.leagueScoring??(d.format==="pools"?DEFAULT_POOL_SCORING:undefined),totalPointTieBreak:!!d.matchFormats};
        poolFeeds.push(id);
        groups.push(group);
        let ring:Seat[]=entrants.map(source);
        if(ring.length%2)ring.push(undefined);
        for(let round=1;round<ring.length;round++) {
          for(let i=0;i<ring.length/2;i++) {
            const a=ring[i],b=ring[ring.length-1-i];
            if(a&&b&&!(withdrew?.duringPools&&(a.id===withdrew.id||b.id===withdrew.id)))
              group.games.push(game(name,round,a,b,id,undefined,id+"-r"+round+"-"+i));
          }
          ring=[ring[0],ring[ring.length-1],...ring.slice(1,-1)];
        }
        if(group.qualify)qualifiers.push({type:"qualifier",id,position:0});
      });
      if(plan){
        let field:Seat[]=(plan.layout?.seats??[]).map(key=>{
          if(!key)return undefined;
          const [index,place]=key.split(":").map(Number);
          return {type:"qualifier",id:d.id+"-group-"+index,position:place-1};
        });
        if(!plan.certified&&!field.length)continue;
        for(let round=1;field.length>1;round++){
          const left=field.length,stage=left===2?"Final":left===4?"Semifinals":left===8?"Quarterfinals":"Round of "+left;
          field=pair(stage,round,field).map(({win,match})=>{
            if(match){
              match.pendingDraw=!plan.certified;
              match.poolFeeds=poolFeeds;
              match.lateWithdrawal=plan.lateWithdrawal;
            }
            return win;
          });
        }
        continue;
      }
      if(!qualifiers.length)continue;
      // Rank group winners ahead of runners-up. Reverse and rotate runners-up
      // so a pool's two qualifiers cannot meet in their first playoff match.
      const runners=[...qualifiers.slice(1),qualifiers[0]].map(q=>({...q,position:1}));
      const playoffSize=2**Math.ceil(Math.log2(qualifiers.length*2));
      let playoff:Seat[]=slots([...qualifiers,...runners]);
      if(qualifiers.length>1) {
        // If a seeded first-round pair shares a group, swap the runner-up with
        // a different runner-up whose opposing group also remains distinct.
        for(let i=0;i<playoff.length;i+=2) {
          const a=playoff[i],b=playoff[i+1];
          if(!a||!b||a.id!==b.id)continue;
          for(let j=0;j<playoff.length;j++) {
            const x=playoff[j],opp=playoff[j^1];
            if(x?.type==="qualifier"&&x.position===1&&x.id!==a.id&&opp?.id!==b.id) {
              const runner=a.type==="qualifier"&&a.position===1?i:i+1;
              [playoff[runner],playoff[j]]=[playoff[j],playoff[runner]];break;
            }
          }
        }
      }
      for(let round=1;playoff.length>1;round++)playoff=pair(playoff.length===2?"Final":"Playoffs",round,playoff).map(m=>m.win);
      if(playoffSize<2)throw new Error("Pool playoff needs two qualifiers");
      continue;
    }
    let field:Seat[]=slots([...d.entries].sort((a,b)=>a.seed-b.seed).map(source));
    const drops:Seat[][]=[];
    for(let round=1;field.length>1;round++) {
      const stage=d.format==="double-elimination"?"Winners’ bracket":field.length===2?"Final":"Knockout";
      const ms=pair(stage,round,field);
      drops.push(ms.map(m=>m.lose));field=ms.map(m=>m.win);
    }
    if(d.format!=="double-elimination"||!drops.length)continue;
    let survivors=pair("Losers’ bracket",1,drops[0]).map(m=>m.win);
    let round=2;
    for(let r=1;r<drops.length;r++) {
      // Feed the opposite pair of upper-bracket losers where available.
      const opponents=drops[r].map((x,i,a)=>a[i^1]??((i^1)>=a.length?x:undefined));
      survivors=opponents.map((o,i)=>play("Losers’ bracket",round,survivors[i],o).win);
      round++;
      if(r<drops.length-1){survivors=pair("Losers’ bracket",round,survivors).map(m=>m.win);round++;}
    }
    const lower=drops.length===1?drops[0][0]:survivors[0];
    const final=play("Grand final",1,field[0],lower);
    if(final.match)play("Final reset · if needed",1,field[0],lower,final.match.id);
  }
  return {divisions,games,groups,entries:all,byId:new Map(games.map(g=>[g.id,g])),groupById:new Map(groups.map(g=>[g.id,g]))};
}

export function dependencies(draw:Draw,g:Game):string[] {
  const from=(s:Source)=>s.type==="entry"?[]:s.type==="qualifier"?draw.groupById.get(s.id)!.games.map(x=>x.id):[s.id];
  const governed=g.poolFeeds?.flatMap(id=>draw.groupById.get(id)?.games.map(m=>m.id)??[])??[];
  return [...new Set([...from(g.a),...from(g.b),...governed,...(g.onlyIfBWon?[g.onlyIfBWon]:[])])];
}

export function standings(group:Group,results:Map<string,Result>):Standing[] {
  const matches=group.games.flatMap(g=>{
    const r=results.get(g.id);
    if(!r)return [];
    return [{a:r.a.id,b:r.b.id,winner:r.winner.id,
      pointsA:r.walkover?0:r.scores.reduce((n,[x])=>n+x,0),
      pointsB:r.walkover?0:r.scores.reduce((n,[,y])=>n+y,0)}];
  });
  return leagueStandings([...group.entries].sort((a,b)=>a.seed-b.seed),matches,{
    scoring:group.scoring,totalPointTieBreak:group.totalPointTieBreak,complete:matches.length===group.games.length,fallback:"seed",resolveProvisional:true,
    lot:group.tieLot||group.scoring?.countback?lotOrder(group.entries.map(r=>r.id),group.tieLot??group.id):undefined,
  });
}
export const eligibleStandings=(group:Group,results:Map<string,Result>)=>standings(group,results).filter(r=>r.entry.id!==group.ineligible);
export function resolve(draw:Draw,s:Source,results:Map<string,Result>):Entry|undefined {
  if(s.type==="entry")return draw.entries.get(s.id);
  if(s.type==="qualifier"){
    const group=draw.groupById.get(s.id)!;
    return group.games.every(g=>results.has(g.id))?eligibleStandings(group,results)[s.position]?.entry:undefined;
  }
  return results.get(s.id)?.[s.type];
}
export function isActive(game:Game,results:Map<string,Result>):boolean {
  if(!game.onlyIfBWon)return true;
  const final=results.get(game.onlyIfBWon);
  return !final||final.b.id===final.winner.id;
}
export function hash(text:string) {
  let x=2166136261;
  for(let i=0;i<text.length;i++)x=Math.imul(x^text.charCodeAt(i),16777619);
  return x>>>0;
}
function score(game:Game,a:Entry,b:Entry,seed:number,upset?:string,withdrawn?:string):Result {
  withdrawn=game.lateWithdrawal??withdrawn;
  if(a.id===withdrawn||b.id===withdrawn)return {a,b,winner:a.id===withdrawn?b:a,loser:a.id===withdrawn?a:b,scores:[],walkover:true};
  const count=game.team?gameLines(game):game.bestOf??1,needed=Math.ceil(count/2);
  const scores:[number,number][]=[];
  for(let i=0;i<count;i++){
    const r=hash([seed,game.id,a.id,b.id,i].join(":")),favouredA=a.seed<=b.seed;
    const aWins=upset===game.id?!favouredA:r%100<68?favouredA:!favouredA;
    const target=game.gameRules?.target??11;
    const points=Math.max(0,Math.min(3+(r>>>8)%7,target-(target===game.gameRules?.cap?1:game.gameRules?.margin??2)));
    scores.push(aWins?[target,points]:[points,target]);
    if(!game.team&&gamesWon(scores).includes(needed))break;
  }
  const aWon=scores.filter(([x,y])=>x>y).length>scores.length/2;
  return {a,b,winner:aWon?a:b,loser:aWon?b:a,scores};
}
export function playDraw(draw:Draw,played:Set<string>|null,seed=716,upset?:string,withdrawn?:string,manual?:ReadonlyMap<string,Outcome>):Map<string,Result> {
  const results=new Map<string,Result>();
  for(const g of draw.games) {
    if(played&&(!played.has(g.id)||g.pendingDraw)||!isActive(g,results)||g.onlyIfBWon&&!results.has(g.onlyIfBWon))continue;
    const a=resolve(draw,g.a,results),b=resolve(draw,g.b,results);
    if(!a||!b)continue;
    const outcome=manual?.get(g.id);
    if(!outcome){results.set(g.id,score(g,a,b,seed,upset,withdrawn));continue;}
    const aWon=outcomeWinner(outcome)==="a";
    results.set(g.id,{a,b,winner:aWon?a:b,loser:aWon?b:a,scores:outcomeGames(outcome),walkover:outcome.kind==="walkover"});

  }
  return results;
}
export function readyWave(draw:Draw,division:string,results:Map<string,Result>) {
  const open=draw.games.filter(g=>g.division===division&&!g.pendingDraw&&!results.has(g.id)&&isActive(g,results)&&
    (!g.onlyIfBWon||results.has(g.onlyIfBWon))&&resolve(draw,g.a,results)&&resolve(draw,g.b,results));
  const first=open[0];
  if(!first)return [];
  return open.filter(g=>g.round===first.round&&(first.group?Boolean(g.group):g.stage===first.stage));
}
export function possibleEntries(draw:Draw,results:Map<string,Result>) {
  const cache=new Map<string,Entry[]>();
  function get(s:Source):Entry[]{
    const found=resolve(draw,s,results);
    if(found)return [found];
    const key=s.type+":"+s.id;
    const seen=cache.get(key);
    if(seen)return seen;
    const m=draw.byId.get(s.id);
    const items=s.type==="qualifier"?draw.groupById.get(s.id)?.entries??[]:m?[...new Map([...get(m.a),...get(m.b)].map(e=>[e.id,e])).values()]:[];
    cache.set(key,items);return items;
  }
  return get;
}

