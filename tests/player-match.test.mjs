import assert from "node:assert/strict";
import {test} from "node:test";
import {nextPlayerMatch} from "../src/lib/tournaments/player-match.ts";

const pairs=[{id:"home"},{id:"away"},{id:"spare"},{id:"other"}];
const pool={id:"p2",round:2,pool:0,a:0,b:1,court:"Court 2",time:"10:57"};
test("player schedule reliably selects the assigned personal fixture and leaves out finished or unresolved matches",()=>{
 const state={pairs,matches:[
   pool,
   {...pool,id:"unrelated",a:1,b:2,time:"07:00"},
   {...pool,id:"scored",time:"08:00",outcome:{kind:"walkover",winner:"a"}},
   {...pool,id:"unresolved",b:-1,time:"09:00",stage:"knockout"},
   {...pool,id:"next",time:"10:12",court:"Centre Court"},
 ]};
 assert.deepEqual(nextPlayerMatch(state,"home"),{status:"scheduled",court:"Centre Court",time:"10:12",detail:"Pool A · Round 2"});
 assert.equal(nextPlayerMatch(state,"outsider"),undefined);
 assert.equal(nextPlayerMatch(state,"other"),undefined);
 assert.equal(nextPlayerMatch({...state,matches:[{...pool,startedAt:"2026-12-01"},...state.matches]},"home").status,"in-play");
});
test("an undetermined opponent or court never looks like a confirmed schedule",()=>{
 assert.deepEqual(nextPlayerMatch({pairs,matches:[{...pool,court:undefined}]},"home"),{status:"awaiting-court",detail:"Pool A · Round 2"});
 assert.deepEqual(nextPlayerMatch({pairs,matches:[{...pool,b:-1}]},"home"),{status:"awaiting-match"});
 assert.equal(nextPlayerMatch({pairs,matches:[{...pool,outcome:{kind:"score",a:11,b:3}}]},"home"),undefined);
});
