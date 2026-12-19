import assert from "node:assert/strict";
import test from "node:test";
import { reviewScoreCorrection } from "../src/lib/tournaments/score-correction.ts";
import { liveKnockoutQualifiers,knockoutMatches } from "../src/lib/tournaments/live-pools.ts";
import { qualifierKey } from "../src/lib/rehearsal/pool-draw.ts";

const score=(a,b)=>({kind:"score",a,b});
const pairs=Array.from({length:6},(_,i)=>({id:"p"+i,label:"Player "+i}));
const groupState=()=>{
  const state={pairs,checkedIn:[],pools:{groups:[[0,1,2],[3,4,5]],advance:1,seed:"fictional"},matches:[
    {id:"a1",a:0,b:1,pool:0,round:1,outcome:score(11,5)},
    {id:"a2",a:0,b:2,pool:0,round:2,outcome:score(11,5)},
    {id:"a3",a:1,b:2,pool:0,round:3,outcome:score(11,5)},
    {id:"b1",a:3,b:4,pool:1,round:1,outcome:score(11,5)},
    {id:"b2",a:3,b:5,pool:1,round:2,outcome:score(11,5)},
    {id:"b3",a:4,b:5,pool:1,round:3,outcome:score(11,5)}]};
  const qs=liveKnockoutQualifiers(state);
  state.pools.knockout={seats:qs.map(qualifierKey),entries:Object.fromEntries(qs.map(q=>[qualifierKey(q),q.pair]))};
  state.matches.push(...knockoutMatches(state).map(m=>({...m,startedAt:"2026-12-20T12:00:00Z",outcome:score(11,3)})));
  return state;
};
test("locked pool allows a score correction only when the frozen qualification is identical",()=>{
  const state=groupState(),before=structuredClone(state);
  assert.equal(reviewScoreCorrection(state,"a1",score(11,4)).ok,true);
  assert.equal(reviewScoreCorrection(state,"a1",score(0,11)).ok,false);
  assert.deepEqual(state,before,"preview never mutates the original result or draw");
  // An inconsistent historical draw must fail closed, even if the new score has the same winner.
  state.pools.knockout.entries["0:1"]=1;
  assert.equal(reviewScoreCorrection(state,"a1",score(11,4)).ok,false);
});
test("an unqualified pool result may change winner without altering the actual knockout entrants",()=>{
  const state=groupState();
  assert.equal(reviewScoreCorrection(state,"a3",score(5,11)).ok,true);
});
function knockout(){
  const state={pairs:pairs.slice(0,4),checkedIn:[],standaloneKnockout:{seats:["a","b","c","d"],entries:{a:0,b:1,c:2,d:3}},matches:[]};
  state.matches=knockoutMatches(state);
  state.matches[0].outcome=score(11,5);
  state.matches[1].outcome=score(11,5);
  state.matches=knockoutMatches(state);
  return state;
}
test("same-winner knockout correction keeps a scored final intact; a changed finalist is blocked",()=>{
  const state=knockout(),last=state.matches.at(-1);
  last.outcome=score(11,3);last.startedAt="2026-12-20T14:00:00Z";
  const before=structuredClone(state);
  assert.equal(reviewScoreCorrection(state,state.matches[0].id,score(11,7)).ok,true);
  const blocked=reviewScoreCorrection(state,state.matches[0].id,score(4,11));
  assert.equal(blocked.ok,false);
  assert.deepEqual(blocked.affected,[last.id]);
  assert.deepEqual(state,before);
});
test("changed unplayed future fixture is identified, but official-owned fixture is protected",()=>{
  const state=knockout(),last=state.matches.at(-1);
  const review=reviewScoreCorrection(state,state.matches[0].id,score(3,11));
  assert.equal(review.ok,true);assert.equal(review.changesDraw,true);assert.deepEqual(review.affected,[last.id]);
  last.official={account:"official",assignedBy:"host",name:"QA official"};
  assert.equal(reviewScoreCorrection(state,state.matches[0].id,score(3,11)).ok,false);
  assert.equal(reviewScoreCorrection(state,"absent",score(3,11)).ok,false);
});
