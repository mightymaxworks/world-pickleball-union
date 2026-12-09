import assert from "node:assert/strict";
import {test} from "node:test";
import {projectMixedPoints} from "../src/lib/tournaments/ranking-preview.ts";

function edition(i,{points=0,year=2026,tier="T5",revision=1,person="a",duplicate=false,field=4,walkover=false}={}){
  return {eventSlug:"cup-"+i,divisionId:"mixed",event:"Cup "+i,division:"Mixed Doubles",date:year+"-11-01",tier,revision,
    players:[[{name:"Alex",person},{name:"Partner"}],...(duplicate?[[{name:"Duplicate",person}]]:[])],
    result:{pairs:Array.from({length:field},(_,i)=>"Pair "+i),matches:[{a:0,b:1,round:1,stage:"knockout",
      outcome:walkover?{kind:"walkover",winner:"a"}:{kind:"score",a:11,b:7}}],
      standings:[],pools:[{name:"A",rows:[]}],bracket:{seats:[0,1,2,3],entries:[]},
      final:points===1?{winner:1,runnerUp:0}:{winner:0,runnerUp:1}}};
}
test("corrected editions replace, and best 10 ignores repeat rows and other calendar years",()=>{
  const previous=Array.from({length:9},(_,i)=>edition(i,{tier:"T4"}));
  const bubble=edition(20,{points:1});
  const selected=edition(99,{points:1,revision:2});
  const high=edition(99,{revision:1});
  const extras=[...previous,...previous,high,bubble,edition(66,{tier:"T1",year:2025})];
  const draft=projectMixedPoints(extras,selected);
  const verified=projectMixedPoints(extras,high);
  // Equal awards break on event slug. The original would count; the correction falls outside.
  assert.equal(verified.pairs.find(p=>p.pair===0).players[0].state,"counts");
  const [alex,unclaimed]=draft.pairs.find(p=>p.pair===0).players;
  assert.equal(alex.points,53);assert.equal(alex.state,"outside");
  assert.equal(unclaimed.state,"pending");
  assert.equal(JSON.stringify(draft).includes('"person"'),false);
});
test("the preview reduces small fields, holds duplicate identities and excludes walkovers",()=>{
  const e=edition(2,{field:7,duplicate:true,tier:"T2"});
  const result=projectMixedPoints([],e);
  const player=result.pairs.find(p=>p.pair===0).players[0];
  assert.equal(player.fieldPercent,75);assert.equal(player.points,563);assert.equal(player.state,"pending");
  assert.deepEqual(projectMixedPoints([],edition(2,{walkover:true})).pairs,[]);
});
