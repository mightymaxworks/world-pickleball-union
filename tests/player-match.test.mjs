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

test("next match uses event-local day before time and keeps later days visible",()=>{
 const pair={id:"entrant",label:"Player"};
 const state={pairs:[pair,{id:"opponent",label:"Opponent"}],matches:[
   {id:"last",a:0,b:1,round:2,date:"2026-12-09",court:"Old label",courtId:"arena",time:"08:30"},
   {id:"first",a:0,b:1,round:1,court:"Court 1",time:"16:30"},
 ]};
 const context={eventDay:"2026-12-08",today:"2026-12-08",plan:{courts:[{id:"arena",name:"Centre Court"}]}};
 assert.equal(nextPlayerMatch(state,pair.id,context).time,"16:30");
 const later=nextPlayerMatch(state,pair.id,{...context,today:"2026-12-09"});
 assert.equal(later.day,"2026-12-09");
 assert.equal(later.court,"Centre Court");
});

test("private selection returns a reference only for the exact confirmed upcoming match",()=>{
 const context={eventDay:"2026-12-08",today:"2026-12-08",reference:id=>"PUBLIC-"+id};
 assert.equal(nextPlayerMatch({pairs,matches:[pool,{...pool,id:"earlier",time:"09:00"}]},"home",context)?.matchCode,"PUBLIC-earlier");
 assert.equal(nextPlayerMatch({pairs,matches:[{...pool,b:-1}]},"home",context)?.matchCode,undefined);
});
