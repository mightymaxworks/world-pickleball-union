import assert from "node:assert/strict";
import test from "node:test";
import { attentionConflicts,attentionBookingKey } from "../src/lib/scheduling/attention-conflicts.ts";
import { unknownImported,passportSource } from "../src/lib/scheduling/participant-overlap.ts";

const booking=(id,fields={})=>({id,division:"singles",date:"2026-12-20",court:"Court 1",courtId:"c1",start:540,minutes:15,rest:10,players:["one"],status:"scheduled",...fields});
const peer=(fields={})=>booking("match",{division:"teams",court:"Court 2",courtId:"c2",start:552,...fields});
const check=(...bookings)=>attentionConflicts(bookings,"Asia/Singapore");
const result=(a,b)=>check(a,b).found.get(attentionBookingKey(a.division,a.id));
test("confirmed duplicate identities emit player or rest conflicts",()=>{
  const a=booking("match");
  assert.equal(result(a,peer()),"player-conflict");
  assert.equal(result(a,peer({start:564})),"rest-conflict");
  assert.equal(result(a,peer({start:565})),undefined);
  assert.equal(result(a,peer({players:["another",passportSource]})),undefined);
  assert.equal(result(booking("a",{players:[unknownImported]}),peer({players:[passportSource]})),undefined);
});
test("verified official identity detects both sides and does not require rest between referee-only duties",()=>{
  const a=booking("match",{official:{account:"ref",person:"two"}});
  assert.equal(result(a,peer({players:["two"],start:564})),"referee-conflict");
  const b=peer({players:["two"],start:560});
  assert.equal(result(b,a),"referee-conflict");
  const c=peer({players:["three"],official:{account:"ref"},start:555});
  assert.equal(result(a,c),undefined);
  assert.equal(result(a,{...c,start:554}),"referee-conflict");
});
test("actual finish is rounded upward and uses the event time zone",()=>{
  const final=peer({finishedAt:"2026-12-20T01:05:30Z",status:"complete"});
  assert.equal(result(booking("a",{start:555}),final),"rest-conflict");
  assert.equal(result(booking("a",{start:556}),final),undefined);
});
test("confirmed collisions include active pairs but never infer remaining time or unnamed court identities",()=>{
  const active=booking("a",{status:"playing"});
  assert.equal(result(active,peer({status:"playing",start:720})),"player-conflict");
  assert.equal(result(active,peer()),undefined);
  assert.equal(result(booking("a",{courtId:undefined}),peer({division:"doubles",court:"Court 1",courtId:undefined,players:["two"]})),undefined);
  assert.equal(result(booking("a"),peer({court:"Court 1",courtId:"c1",players:["two"]})),"court-conflict");
});
test("invalid booked times and oversized inputs explicitly limit coverage",()=>{
  assert.equal(check(booking("a",{minutes:undefined})).limited,true);
  assert.equal(check(...Array.from({length:2001},(_,i)=>booking(String(i)))).limited,true);
});
