import assert from "node:assert/strict";
import {test} from "node:test";
import {makeDraw,playDraw} from "../src/lib/rehearsal/draw.ts";
import {division} from "../src/lib/rehearsal/fixture.ts";
import {rehearsalPlacements} from "../src/lib/rehearsal/sporting-preview.ts";

const fixture=format=>division({id:"test",name:"Open doubles",size:8,people:Array.from({length:16},(_,i)=>i+1),unit:"doubles",format});

test("the private record stays pending until playoffs finish and then mirrors the simulated bracket and pool positions",()=>{
 const d=fixture("pools"),draw=makeDraw([d]),results=playDraw(draw,null,42);
 const poolOnly=new Map(draw.games.filter(g=>g.group).map(g=>[g.id,results.get(g.id)]));
 assert.equal(rehearsalPlacements(draw,d,poolOnly).complete,false);
 assert.equal(rehearsalPlacements(makeDraw([{...d,groups:[]}]),{...d,groups:[]},new Map()).placements.size,0);
 assert.equal(rehearsalPlacements({...draw,games:draw.games.filter(g=>g.group)},d,poolOnly).complete,false);
 const final=results.get(draw.games.at(-1).id);
 const preview=rehearsalPlacements(draw,d,results);
 assert.equal(preview.complete,true);
 assert.equal(preview.scored,15);
 assert.deepEqual(preview.placements.get(final.winner.id),{place:1,stage:"final"});
 assert.deepEqual(preview.placements.get(final.loser.id),{place:2,stage:"final"});
 assert.equal([...preview.placements.values()].filter(row=>row.stage==="knockout"&&row.place===3).length,2);
 assert.equal([...preview.placements.values()].filter(row=>row.stage==="pools").length,4);
});

test("a single round-robin table supplies its final positions and double elimination respects the reset",()=>{
 const roundRobin=fixture("round-robin"),draw=makeDraw([roundRobin]);
 const table=rehearsalPlacements(draw,roundRobin,playDraw(draw,null,42));
 assert.deepEqual([...table.placements.values()].map(p=>p.place),[1,2,3,4,5,6,7,8]);
 assert.ok([...table.placements.values()].every(p=>p.stage==="round-robin"));
 const double=fixture("double-elimination"),bracket=makeDraw([double]);
 const grand=bracket.games.find(g=>g.stage==="Grand final"),reset=bracket.games.at(-1);
 for(const seed of [42,123,456]){
   const scores=playDraw(bracket,null,seed);
   const latest=scores.get(reset.id)??scores.get(grand.id);
   const preview=rehearsalPlacements(bracket,double,scores);
   assert.equal(preview.complete,true);
   assert.deepEqual(preview.placements.get(latest.winner.id),{place:1,stage:"final"});
 }
});
