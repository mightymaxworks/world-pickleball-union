import assert from "node:assert/strict";
import test from "node:test";
import {deriveAttentionV6} from "../src/lib/events/attention-v6.ts";
const division=(id="a",coverage="complete",closeout="scores")=>({id,name:"Division "+id,coverage,closeout});
const match=(id,options={})=>({id,divisionId:"a",matchCode:"TEST-"+id,state:"Upcoming",ready:true,reservation:false,hasBooking:true,officialReport:false,officialFlag:false,confirmedConflict:false,...options});

test("upcoming scheduled matches, in-play matches and provisional reservations are not missing scores",()=>{
  const result=deriveAttentionV6([division()],[match("1"),match("2",{state:"In play"}),match("3",{ready:false,reservation:true,hasBooking:false})]);
  assert.equal(result.status,"no-detected-actions");assert.deepEqual(result.items,[]);
});
test("explicit reports, flags, finished matches, verified conflicts and planning have distinct priorities",()=>{
  const overview=deriveAttentionV6([division(),division("b","partial","correction")],[
    match("report",{officialReport:true,state:"Awaiting score"}),
    match("flag",{officialFlag:true}),
    match("finish",{state:"Awaiting score"}),
    match("conflict",{confirmedConflict:true}),
    match("plan",{hasBooking:false}),
    match("complete",{state:"Finished",officialReport:true}),
    match("report",{officialReport:true,state:"Awaiting score"}),
  ]);
  assert.deepEqual(overview.items.map(t=>t.reason),["result-correction","official-report","official-flag","finished-without-result","court-conflict","plan-booking"]);
  assert.equal(overview.items.at(-1).lane,"planning");
  assert.deepEqual(overview.unknownDivisionIds,["b"]);
  assert.equal(overview.status,"action-needed");
  assert.equal(overview.items[1].matchId,"report");
});
test("unavailable, unsupported, and absent divisions cannot be reported as complete",()=>{
  const overview=deriveAttentionV6([division("a","unavailable"),division("b","complete","unsupported")],[match("x",{officialReport:true}),match("y",{divisionId:"missing"})]);
  assert.equal(overview.status,"incomplete-coverage");
  assert.deepEqual(overview.unknownDivisionIds,["a","b","missing"]);
  assert.deepEqual(overview.items,[]);
});
test("cross-division exact IDs are distinct and neutral planning does not signal urgent action",()=>{
  const result=deriveAttentionV6([division("a"),division("b")],[match("x",{hasBooking:false}),match("x",{divisionId:"b",hasBooking:false})]);
  assert.equal(result.status,"planning-needed");
  assert.equal(new Set(result.items.map(t=>t.id)).size,2);
});
test("authoritative closeout states lead to review without automatically publishing",()=>{
  const result=deriveAttentionV6([division("a","complete","draw"),division("b","complete","publish")],[]);
  assert.deepEqual(result.items.map(t=>t.reason),["draw-review","publication-review"]);
});
test("mixed 300 fixture synthetic classifier remains deterministic; not a full scheduling stress test",()=>{
  const divisions=Array.from({length:32},(_,i)=>division("d"+i,i===31?"partial":"complete"));
  const fixtures=Array.from({length:300},(_,i)=>match("m"+i,{divisionId:"d"+i%32,officialReport:i%23===0,state:i%41===0?"Awaiting score":"Upcoming",hasBooking:i%7!==0}));
  const a=deriveAttentionV6(divisions,fixtures),b=deriveAttentionV6([...divisions].reverse(),[...fixtures].reverse());
  assert.deepEqual(a,b);
  assert.equal(a.status,"action-needed");
  assert.ok(a.unknownDivisionIds.includes("d31"));
  assert.ok(a.items.length<fixtures.length);
});
