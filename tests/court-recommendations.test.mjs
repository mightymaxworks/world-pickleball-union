import assert from "node:assert/strict";
import {test} from "node:test";
import {recommendOpenCourt,recommendOnTimeline,venueMinute} from "../src/lib/scheduling/court-recommendations.ts";
import {courtAdvisoryPractice} from "../src/lib/scheduling/court-advisory-practice.ts";
const edit=(b,id,x)=>({...b,matches:b.matches.map(m=>m.id===id?{...m,...x}:m)});

test("same-time wins on a tie, projects a second division, and never mutates the actual schedule",()=>{
  const b=courtAdvisoryPractice("rescue"), saved=structuredClone(b);
  const advice=recommendOpenCourt(b,"c2");
  assert.equal(advice.recommendation,"same-time");
  assert.equal(advice.sameTime.move.start,"11:15");
  assert.equal(advice.sameTime.lateBefore-advice.sameTime.lateAfter,18);
  assert.equal(advice.sameTime.impact.length,b.matches.length);
  assert.deepEqual(advice.sameTime.impact.filter(r=>r.before!==r.after).map(r=>[r.id,r.before,r.after]),
    [["main","11:24","11:15"],["later","11:50","11:41"]]);
  assert.deepEqual(b,saved);
  assert.ok(!JSON.stringify(advice).includes('"players"'));
});
test("early wins only when it reduces another delay beyond a court-only move",()=>{
  const a=recommendOpenCourt(courtAdvisoryPractice("early"),"c2");
  assert.equal(a.recommendation,"early");
  assert.equal(a.early.move.start,"11:10");
  assert.equal(a.early.lateBefore-a.early.lateAfter,22);
  assert.equal(a.sameTime.lateBefore-a.sameTime.lateAfter,18);
});
test("missing check-in, missing identity, pinned matches and a court still in play are not offered",()=>{
  const b=courtAdvisoryPractice("rescue");
  for(const state of [courtAdvisoryPractice("hold"),edit(b,"main",{players:["kai"]}),edit(b,"main",{fixed:true}),
    edit(b,"active",{court:"c2",actualStart:630})]){
    const a=recommendOpenCourt(state,"c2");
    assert.equal(a.recommendation,"keep");assert.equal(a.early,undefined);assert.equal(a.sameTime,undefined);
  }
});
test("keeps useful idle capacity and will not worsen a following booking",()=>{
  const b=courtAdvisoryPractice("rescue");
  const keep=edit(b,"active",{state:"finished",finished:655});
  assert.equal(recommendOpenCourt(keep,"c2").recommendation,"keep");
  const reserved=edit(b,"reserved",{start:680});
  assert.equal(recommendOpenCourt(reserved,"c2").sameTime,undefined);
});
test("actual finish, longer cross-division rest, and venue timezone count",()=>{
  const b=courtAdvisoryPractice("rescue");
  const n=edit(b,"active",{players:["ali","mei"],state:"finished",finished:658,rest:25});
  const a=recommendOpenCourt(n,"c2");
  assert.equal(a.sameTime,undefined);assert.equal(a.early,undefined);
  assert.deepEqual(venueMinute("2027-05-08T16:10:00Z","Asia/Hong_Kong"),{date:"2027-05-09",minute:10});
});


test("timeline picks the useful court even when the first court is busy and preserves same-time preference",()=>{
  const board=courtAdvisoryPractice("rescue");
  const advice=recommendOnTimeline(board,["c1","c3","c2"]);
  assert.equal(advice.court,"Court 2");
  assert.equal(advice.recommendation,"same-time");
  assert.deepEqual(advice,recommendOpenCourt(board,"c2"));
  assert.equal(recommendOnTimeline(board,[]),undefined);
});

test("an early real finish clears the court; an overrun needs a current estimate",()=>{
  const b=courtAdvisoryPractice("rescue");
  const early=edit(b,"active",{state:"finished",finished:659});
  assert.equal(recommendOpenCourt(early,"c2").recommendation,"keep");
  const overrun={...b,now:660};
  const unknown=edit(overrun,"active",{actualStart:630});
  assert.equal(recommendOpenCourt(unknown,"c2").recommendation,"keep");
  const estimated=edit(unknown,"active",{estimatedFinish:687,actualStart:630});
  const advice=recommendOpenCourt(estimated,"c2");
  assert.equal(advice.recovery.booked,"11:15");
  assert.equal(advice.recovery.expected,"11:27");
  assert.equal(advice.recommendation,"same-time");
});

test("rechecking an early offer preserves the exact time only while notice and readiness still permit it",()=>{
  const b=courtAdvisoryPractice("early"), offer={id:"main",start:670,kind:"early"};
  assert.equal(recommendOpenCourt(b,"c2",offer).early.move.courtId,"c2");
  assert.equal(recommendOpenCourt({...b,now:661},"c2",offer).early,undefined);
  assert.equal(recommendOpenCourt(edit(b,"main",{checked:1}),"c2",offer).early,undefined);
});
