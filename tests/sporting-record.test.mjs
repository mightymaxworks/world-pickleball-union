import assert from "node:assert/strict";
import {test} from "node:test";
import {calculateProvisionalAwards, markBestTen, pilotDiscipline, verifiedPlacements} from "../src/lib/tournaments/sporting-record.ts";

const input={tier:"T5",discipline:"mens-doubles",season:2026};
function completed(size=6){
  return {pairs:Array.from({length:size},(_,i)=>"Pair "+i),standings:[],
    pools:[{name:"Pool A",rows:[{pair:0,place:1},{pair:2,place:2},{pair:4,place:3}]},
      {name:"Pool B",rows:[{pair:1,place:1},{pair:3,place:2},{pair:5,place:3}]}],
    bracket:{seats:[0,3,1,2]},final:{winner:0,runnerUp:1},matches:[
      {stage:"knockout",round:1,a:0,b:3,outcome:{kind:"score",a:11,b:7}},
      {stage:"knockout",round:1,a:1,b:2,outcome:{kind:"score",a:11,b:6}},
      {stage:"knockout",round:2,a:0,b:1,outcome:{kind:"score",a:11,b:8}},
    ]};
}
test("verified placements distinguish tied knockout places from a pool finish",()=>{
  const places=verifiedPlacements(completed());
  assert.deepEqual(places.get(0),{place:1,stage:"final"});
  assert.deepEqual(places.get(1),{place:2,stage:"final"});
  assert.deepEqual(places.get(2),{place:3,stage:"knockout"});
  assert.deepEqual(places.get(3),{place:3,stage:"knockout"});
  assert.deepEqual(places.get(4),{place:3,stage:"pools",pool:"Pool A"});
  const roundRobin=verifiedPlacements({standings:[{pair:0,place:2}],matches:[]});
  assert.deepEqual(roundRobin.get(0),{place:2,stage:"round-robin"});
});

test("provisional points apply the field instead of using pool points or pretending a walkover is eligible",()=>{
  assert.deepEqual(calculateProvisionalAwards(completed(),input).awards[0],{points:113,fieldPercent:75,placePoints:150});
  assert.equal(calculateProvisionalAwards(completed(8),input).awards[0].points,150);
  assert.equal(calculateProvisionalAwards(completed(8),{...input,tier:"T1"}).awards[0].points,1000);
  const result=completed();
  result.matches[0].outcome={kind:"walkover",winner:"a"};
  assert.deepEqual(calculateProvisionalAwards(result,input).awards,{});
  assert.deepEqual(verifiedPlacements(result).get(0),{place:1,stage:"final"});
  assert.equal(pilotDiscipline("doubles"),undefined);
  assert.equal(pilotDiscipline("mens-doubles",35),undefined);
  assert.equal(pilotDiscipline("mixed"),"mixed-doubles");
});

test("calendar-year best ten is deterministic, discipline-scoped, and can be replayed after a corrected award",()=>{
  const records=Array.from({length:12},(_,i)=>({date:"2026-01-"+String(i+1).padStart(2,"0"),eventSlug:"cup-"+i,divisionId:"one",
    award:{...input,points:10}}));
  const earliest={...records[0],award:{...input,points:30,season:2025}};
  const different={...records[0],award:{...input,points:40,discipline:"womens-doubles"}};
  const body=[...records.slice().reverse(),earliest,different];
  assert.deepEqual(markBestTen(body),[{season:2026,discipline:"mens-doubles",counted:10,points:100},
    {season:2026,discipline:"womens-doubles",counted:1,points:40},{season:2025,discipline:"mens-doubles",counted:1,points:30}]);
  assert.deepEqual(records.filter(r=>!r.award.counted).map(r=>r.eventSlug),["cup-10","cup-11"]);
  records[11].award.points=50;
  assert.equal(markBestTen(body)[0].points,140);
  assert.equal(records[11].award.counted,true);
  assert.equal(records[9].award.counted,false);
});
