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
