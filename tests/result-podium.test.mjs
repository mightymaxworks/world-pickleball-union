import assert from "node:assert/strict";
import test from "node:test";
import {individualPodium,teamPodium,verifiedTeamPlacings} from "../src/lib/tournaments/result-podium.ts";
const score={kind:"score",a:11,b:4};
const result={pairs:["A","B","C","D"],matches:[],standings:[],final:{winner:0,runnerUp:1}};
test("verified bronze identifies third and fourth; no bronze is inferred",()=>{
  assert.deepEqual(individualPodium(result),[{place:1,name:"A",entrantIndex:0},{place:2,name:"B",entrantIndex:1}]);
  const bronze={id:"bronze",placement:"third-place",a:2,b:3,outcome:score};
  assert.deepEqual(individualPodium({...result,matches:[bronze]}),[{place:1,name:"A",entrantIndex:0},{place:2,name:"B",entrantIndex:1},{place:3,name:"C",entrantIndex:2},{place:4,name:"D",entrantIndex:3}]);
});
test("round robin preserves tied ranks and pool-only results have no false category podium",()=>{
  const tables={...result,final:undefined,standings:[{pair:0,place:1},{pair:1,place:1},{pair:2,place:3},{pair:3,place:4}]};
  assert.deepEqual(individualPodium(tables).map(row=>row.place),[1,1,3,4]);
  assert.deepEqual(individualPodium({...tables,pools:[{name:"Group A",rows:tables.standings}]}),[]);
});
test("team final identifies runner-up but never invents bronze",()=>{
  const team={champion:"Blue",ties:[{stage:"final",winner:"b",teams:["Green","Blue"]}]};
  assert.deepEqual(teamPodium(team),[{place:1,name:"Blue"},{place:2,name:"Green"}]);
  assert.deepEqual(teamPodium({...team,champion:undefined}),[]);
  assert.deepEqual(verifiedTeamPlacings("Blue",["Green","Blue"]),teamPodium(team));
  assert.deepEqual(verifiedTeamPlacings("Blue",["Red","Green"]),[{place:1,name:"Blue"}]);
  assert.deepEqual(verifiedTeamPlacings(undefined,["Blue","Green"]),[]);
  assert.deepEqual(verifiedTeamPlacings("Blue"),[{place:1,name:"Blue"}]);
});

