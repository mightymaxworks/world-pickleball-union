import test from "node:test";
import assert from "node:assert/strict";
import {courtActivity,courtMatchStatus,awaitingVerification} from "../src/app/event-studio/court-activity.ts";

const item=(id,state,note)=>({id,state,note});

test("no match booking never claims an available court",()=>{
  const activity=courtActivity([]);
  assert.equal(activity.status,"No match scheduled");
  assert.equal(activity.summary,"");
  assert.equal(activity.upcoming.length,0);
});

test("court activity distinguishes booked, live, awaiting score, verification and finished",()=>{
  const items=[item("a","Upcoming"),item("b","In play"),item("c","Awaiting score"),item("d","Awaiting score","Score awaiting verification"),item("e","Finished")];
  const snapshot=JSON.stringify(items);
  const activity=courtActivity(items);
  assert.equal(activity.status,"In play");
  assert.equal(activity.summary,"1 in play · 1 scheduled · 1 awaiting score · 1 awaiting verification · 1 finished");
  assert.deepEqual(activity.upcoming.map(i=>i.id),["a"]);
  assert.deepEqual(activity.reviewNotPlaying.map(i=>i.id),["d"]);
  assert.deepEqual(activity.awaiting.map(i=>i.id),["c"]);
  assert.deepEqual(activity.finished.map(i=>i.id),["e"]);
  assert.equal(JSON.stringify(items),snapshot);
  assert.deepEqual(items.map(courtMatchStatus),["Scheduled","In play","Awaiting score","Awaiting verification","Finished"]);
});

test("an unresolved report is not the next playable booking",()=>{
  const report={id:"report",state:"Upcoming",deskNote:"Score awaiting verification"};
  const later=item("later","Upcoming");
  const finished=item("past","Finished");
  const activity=courtActivity([report,later,finished]);
  assert.ok(awaitingVerification(report));
  assert.equal(activity.status,"Awaiting verification");
  assert.deepEqual(activity.upcoming,[later]);
  assert.deepEqual(activity.reviewNotPlaying,[report]);
});

test("a report on a match still recorded in play keeps both facts visible without duplicating its row",()=>{
  const live=item("live","In play","Score awaiting verification");
  const activity=courtActivity([live]);
  assert.equal(courtMatchStatus(live),"In play");
  assert.equal(activity.status,"In play");
  assert.deepEqual(activity.playing,[live]);
  assert.deepEqual(activity.review,[live]);
  assert.deepEqual(activity.reviewNotPlaying,[]);
  assert.equal(activity.summary,"1 in play · 1 awaiting verification");
});

test("only recorded completion is reported as finished, not verified",()=>{
  assert.equal(courtActivity([item("f","Finished")]).status,"Finished");
  assert.equal(courtActivity([item("a","Awaiting score")]).status,"Awaiting score");
  assert.equal(courtActivity([item("s","Upcoming")]).status,"Scheduled");
});
