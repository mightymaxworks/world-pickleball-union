import test from "node:test";
import assert from "node:assert/strict";
import {rehearsalBoard,rehearsalReview,initialRehearsal} from "../src/lib/scheduling/court-call-rehearsal.ts";
import {reviewCourtCalls,nextCourtCall,announcementText,callVoices} from "../src/lib/scheduling/court-calls.ts";

const codes=b=>reviewCourtCalls(b).ready.map(x=>x.code);
test("automatic fictional calls wait for court release and full player rest",()=>{
  assert.deepEqual(rehearsalReview(initialRehearsal).ready.map(x=>x.code),["DEMO-02"]);
  assert.deepEqual(codes(rehearsalBoard({minute:570})),["DEMO-02"]);
  assert.deepEqual(codes(rehearsalBoard({minute:570,courtOneFinished:570})),["DEMO-02"]);
  assert.deepEqual(codes(rehearsalBoard({minute:579,courtOneFinished:570})),["DEMO-02"]);
  assert.deepEqual(codes(rehearsalBoard({minute:580,courtOneFinished:570})),["DEMO-02","DEMO-03"]);
});
test("publication must be exact and unique; hidden, stale and duplicate codes fail closed",()=>{
  for(const change of [
    b=>b.published=b.published.filter(x=>x.code!=="DEMO-02"),
    b=>b.published[1].time="09:05",
    b=>b.published[1].court="Court 3",
    b=>b.published.push({...b.published[1]}),
    b=>b.bookings[2].code="DEMO-02",
    b=>b.published[1].status="playing",
  ]){
    const b=rehearsalBoard(initialRehearsal);change(b);
    assert.deepEqual(codes(b),[]);
  }
});
test("unconfirmed or duplicate player identities never produce a call",()=>{
  for(const change of [b=>b.bookings[1].ready=false,b=>b.bookings[1].players=["fake-c","fake-c"],b=>b.bookings[1].players.push("@unlinked-organiser-entry")]){
    const b=rehearsalBoard(initialRehearsal);change(b);assert.deepEqual(codes(b),[]);
  }
});
test("reserved courts, incomplete earlier bookings, and unknown finishes stop calls",()=>{
  const reserved=rehearsalBoard(initialRehearsal);
  reserved.plan.bookings.push({court:"court-2",date:reserved.day,start:540,minutes:40});
  assert.deepEqual(codes(reserved),[]);
  const earlier=rehearsalBoard(initialRehearsal);
  earlier.bookings[0]={...earlier.bookings[0],court:"Court 2",courtId:"court-2",start:530,status:"scheduled",ready:false};
  assert.deepEqual(codes(earlier),[]);
  const missing=rehearsalBoard({minute:580,courtOneFinished:570});
  delete missing.bookings[0].finishedAt;
  assert.deepEqual(codes(missing),["DEMO-02"]);
  assert.equal(reviewCourtCalls(missing).waiting["finish-unknown"],1);
});
test("output is public-only and locale-specific; every receipt prevents automatic replay",()=>{
  const review=rehearsalReview(initialRehearsal),row=review.ready[0];
  assert.doesNotMatch(JSON.stringify(review),/fake-|fictional|court-2/);
  assert.match(announcementText(row,"en",true),/Rehearsal announcement.*Court 2/);
  assert.match(announcementText(row,"zh-Hans",true),/演练通知.*2 号场地/);
  assert.deepEqual(callVoices("both"),["en","zh-Hans"]);
  for(const status of ["spoken","visual-only","interrupted"])assert.equal(nextCourtCall(review.ready,[{key:row.key,status}]),undefined);
  assert.equal(nextCourtCall(review.ready,[]),row);
});

test("seven-court, three-division rehearsal isolates a player conflict and blocked court",()=>{
 const b=rehearsalBoard(initialRehearsal);
 const template=b.bookings[1],court=b.plan.courts[1],window=b.plan.windows.find(w=>w.court===court.id);
 b.plan.courts=Array.from({length:7},(_,i)=>({...court,id:"court-"+(i+1),name:"Court "+(i+1)}));
 b.plan.windows=b.plan.courts.map(c=>({...window,court:c.id}));
 b.bookings=b.plan.courts.map((c,i)=>({...template,id:"v20-"+i,division:"division-"+(i%3),code:"V20-"+i,court:c.name,courtId:c.id,players:["p-"+i+"a","p-"+i+"b"]}));
 b.published=b.bookings.map(m=>({code:m.code,date:m.date,time:"09:00",court:m.court,status:"scheduled"}));
 assert.equal(codes(b).length,7);
 b.bookings[1].players[0]=b.bookings[0].players[0];
 b.plan.bookings.push({court:"court-7",date:b.day,start:b.minute,minutes:30});
 assert.deepEqual(codes(b).sort(),["V20-2","V20-3","V20-4","V20-5"]);
});
