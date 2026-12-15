import {test} from "node:test";
import assert from "node:assert/strict";
import { leagueStandings, parseLeagueScoring } from "../src/lib/tournaments/league.ts";
import { parseDivisions, publicDivisions, newDivision } from "../src/lib/events/competition.ts";

const ids=["a","b","c","d","e"].map(id=>({id}));
const m=(a,b,pointsA,pointsB)=>({a,b,winner:pointsA>pointsB?a:b,pointsA,pointsB});
const scoring={mode:"league",win:3,loss:0};
test("published division scoring round trips and rejects formats without league play",()=>{
 const division={...newDivision("doubles","demo",[]),format:"pools",leagueScoring:scoring};
 assert.deepEqual(parseDivisions(publicDivisions([division]),x=>typeof x==="string")[0].leagueScoring,scoring);
 assert.equal(parseDivisions([{...division,format:"single-elimination"}],()=>true),null);
 for(const bad of [{win:0,loss:0},{win:1,loss:2},{win:3,loss:-1},{win:1.5,loss:0},{win:3,loss:0,draw:1}]){
  assert.equal(parseLeagueScoring({mode:"league",...bad}),null);
 }
});

test("league points remain separate from court points and apply head-to-head at a completed cutoff",()=>{
 const matches=[m("a","b",11,9),m("a","c",11,7),m("a","d",11,7),m("a","e",11,7),
  m("b","c",11,8),m("b","d",11,9),m("e","b",11,2),m("c","d",11,0),m("c","e",11,0),m("d","e",11,0)];
 const opt={scoring,lot:["c","b","e","d","a"],complete:true};
 const rows=leagueStandings(ids,matches,opt);
 assert.deepEqual(rows.slice(0,3).map(x=>[x.entry.id,x.place,x.leaguePoints]),[["a",1,12],["b",2,6],["c",3,6]]);
 assert.ok(rows[1].difference<rows[2].difference);
 assert.equal(rows[1].reason,"head-to-head");
 const provisional=leagueStandings(ids,matches,{...opt,complete:false});
 assert.deepEqual(provisional.slice(1,3).map(x=>x.place),[2,2]);
});

test("explicit countback overrides the format default and changes who places first",()=>{
 const matches=[m("a","b",11,9),m("a","c",1,11),m("a","d",11,8),m("b","c",11,0),m("b","d",11,0),m("c","d",4,11)];
 const rank=(countback,totalPointTieBreak)=>leagueStandings(ids.slice(0,4),matches,{
   scoring:{mode:"league",win:4,loss:1,countback},complete:true,lot:["d","c","b","a"],totalPointTieBreak,
 });
 assert.deepEqual(rank("head-to-head",true).slice(0,2).map(x=>[x.entry.id,x.leaguePoints]),[["a",9],["b",9]]);
 assert.deepEqual(rank("overall-points",false).slice(0,2).map(x=>[x.entry.id,x.leaguePoints]),[["b",9],["a",9]]);
 const rule={mode:"league",win:4,loss:1,countback:"head-to-head"};
 const division={...newDivision("singles","countback",[]),leagueScoring:rule};
 assert.deepEqual(parseDivisions(publicDivisions([division]),()=>true)[0].leagueScoring,rule);
 assert.equal(parseLeagueScoring({...rule,countback:"unsupported"}),null);
});

test("pool points rank uneven records before score difference, using published win and loss values",()=>{
 const entries=ids.slice(0,4);
 const results=[m("a","b",11,0),m("a","c",0,11),m("a","d",0,11)];
 const opt={scoring:{mode:"league",win:3,loss:1},complete:false,totalPointTieBreak:true};
 const rows=leagueStandings(entries,results,opt);
 assert.deepEqual(rows.map(r=>[r.entry.id,r.leaguePoints,r.difference]),[["a",5,-11],["c",3,11],["d",3,11],["b",1,-11]]);
 assert.equal(rows[1].place,rows[2].place);
});

test("an existing rehearsal division with no points setting shows nine points for three pool wins",async()=>{
 const {makeDraw,standings,eligibleStandings}=await import("../src/lib/rehearsal/draw.ts");
 const entries=ids.slice(0,4).map(({id},i)=>({id,name:id,players:[i],seed:i+1}));
 const draw=makeDraw([{id:"div",name:"Doubles",format:"pools",unit:"doubles",entries,groups:[entries],matchFormats:{pool:1,knockout:1}}]);
 const group=draw.groups[0];
 const scores=new Map(group.games.map(game=>{
  const a=draw.entries.get(game.a.id),b=draw.entries.get(game.b.id);
  const [winner,loser]=a.seed<b.seed?[a,b]:[b,a];
  return [game.id,{a,b,winner,loser,scores:[a===winner?[11,4]:[4,11]]}];
 }));
 assert.deepEqual(standings(group,scores).map(r=>r.leaguePoints),[9,6,3,0]);
 assert.deepEqual(eligibleStandings(group,scores).slice(0,group.qualify).map(r=>r.entry.id),["a","b"]);
});
