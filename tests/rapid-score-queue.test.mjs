import test from "node:test";
import assert from "node:assert/strict";
import {nextScoreBooking,confirmedNextScoreBooking} from "../src/lib/tournaments/rapid-score-queue.ts";
const booking=(id,time,extra={})=>({id,time,day:"2026-11-20",court:"Court 1",courtId:"c1",
  title:id,division:"singles",divisionName:"Singles",state:"Upcoming",scoreQueueReady:true,...extra});
const a=booking("a","09:00");
test("rapid scoring follows the same court and day across individual and team divisions",()=>{
  const b=booking("b","09:20",{division:"doubles"}),c=booking("c","09:40",{division:"teams"});
  const other=booking("other","09:10",{court:"Court 2",courtId:"c2"});
  const tomorrow=booking("tomorrow","09:05",{day:"2026-11-21"});
  assert.equal(nextScoreBooking(a,[tomorrow,c,b,other,a]),b);
  assert.equal(nextScoreBooking(b,[a,b,c]),c);
  assert.equal(nextScoreBooking(c,[a,b,c]),undefined);
});
test("the first pending booking blocks the queue when not eligible; never skip a receipt or unresolved draw",()=>{
  const b=booking("b","09:20",{scoreQueueReady:false}),c=booking("c","09:40");
  assert.equal(nextScoreBooking(a,[a,b,c]),undefined);
  assert.equal(nextScoreBooking(a,[a,{...b,state:"Finished"},c]),c);
  assert.equal(nextScoreBooking(a,[a,{...b,scoreQueueReady:true},booking("overlap","09:20")]),undefined);
  assert.equal(nextScoreBooking(a,[a,booking("overlap","09:00"),c]),undefined);
});
test("save confirmation must re-read schedule and verify that the announced next match is still next",()=>{
  const b=booking("b","09:20",{division:"teams"}),finished={...a,state:"Finished"};
  assert.equal(confirmedNextScoreBooking(a,b,[finished,b]),b);
  for(const bookings of [[a,b],[finished], [finished,{...b,time:"09:25"}], [finished,{...b,title:"Changed lineup"}],
    [finished,{...b,scoreQueueReady:false}], [finished,{...b,state:"Finished"}], [finished,b,booking("new","09:10")],
    [{...finished,courtId:"changed"},b]]){
    assert.equal(confirmedNextScoreBooking(a,b,bookings),undefined);
  }
});
