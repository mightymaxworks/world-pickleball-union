import assert from "node:assert/strict";
import test from "node:test";
import { attentionFromSnapshots } from "../src/lib/events/attention-v6-snapshot.ts";

const div=(options={})=>({id:"a",name:"Doubles",kind:"doubles",format:"pools",registered:1,locked:1,liveRevision:2,verifiedRevision:null,total:2,missingScores:2,missingCourts:0,drawLocked:0,block:"scores",...options});
const row=(match,options={})=>({division:"a",match,matchCode:"WPU-"+match,revision:2,state:"Upcoming",ready:true,reservation:false,court:"Court 1",time:"09:00",officialReport:false,officialFlag:false,...options});

test("matching revisions and explicit official evidence give exact match tasks",()=>{
  const view=attentionFromSnapshots([div()],[row("1"),row("2",{state:"Awaiting score",officialReport:true})]);
  assert.equal(view.status,"action-needed");
  assert.deepEqual(view.items.map(x=>[x.matchId,x.reason]),[["2","official-report"]]);
  assert.deepEqual(view.unknownDivisionIds,[]);
  assert.equal(view.conflictCoverage,"not-checked");
  assert.equal(view.teamCoverage,"not-checked");
});
test("mismatched revision, missing rows, duplicate rows and unsupported team never emit stale tasks",()=>{
  const stale=row("1",{officialFlag:true,revision:3}),good=row("2");
  for(const rows of [[stale,good],[good],[good,good]]){
    const view=attentionFromSnapshots([div({block:"correction"})],rows);
    assert.equal(view.status,"incomplete-coverage");
    assert.deepEqual(view.items,[]);
    assert.deepEqual(view.unknownDivisionIds,["a"]);
  }
  const team=attentionFromSnapshots([div({kind:"team",block:"correction"})],[row("1"),row("2")]);
  assert.deepEqual(team.unknownDivisionIds,["a"]);assert.deepEqual(team.items,[]);
});
test("planning and provisional fixtures do not trigger missing score actions",()=>{
  const view=attentionFromSnapshots([div()],[row("1",{time:null}),row("2",{ready:false,reservation:true,court:null,time:null})]);
  assert.equal(view.status,"planning-needed");
  assert.deepEqual(view.items.map(x=>[x.matchId,x.reason]),[["1","plan-booking"]]);
});
test("unknown schedule division is surfaced, not opened",()=>{
  const view=attentionFromSnapshots([div()],[row("1"),row("2"),row("x",{division:"unexpected",officialReport:true})]);
  assert.equal(view.status,"incomplete-coverage");assert.deepEqual(view.items,[]);
  assert.deepEqual(view.unknownDivisionIds,["unexpected"]);
});

const courtEvidence={basis:"exact-snapshot",courts:[{id:"court-1"},{id:"court-2"}],days:["2026-12-20","2026-12-21"]};
const booking=(id,options={})=>row(id,{day:"2026-12-20",courtId:"court-1",minutes:15,...options});
test("only exact-revision identified upcoming overlaps produce court-booking action",()=>{
  const a=div({total:1}),b=div({id:"b",name:"Singles",total:1});
  const view=attentionFromSnapshots([a,b],[booking("same"),booking("same",{division:"b",time:"09:10"})],courtEvidence);
  assert.equal(view.conflictCoverage,"booked-courts-only");
  assert.deepEqual(view.items.map(x=>[x.divisionId,x.matchId,x.reason]),[["a","same","court-conflict"],["b","same","court-conflict"]]);
  const stale=attentionFromSnapshots([a,b],[booking("same"),booking("same",{division:"b",revision:3,time:"09:10"})],courtEvidence);
  assert.equal(stale.items.length,0);assert.deepEqual(stale.unknownDivisionIds,["b"]);
});
test("adjacent, different date/court, unknown duration, provisional, finished and ETA-dependent overlap are not confirmed conflicts",()=>{
  const a=div();
  for(const options of [{time:"09:15"},{day:"2026-12-21"},{courtId:"court-2"},{courtId:null},{minutes:undefined},{minutes:0},{reservation:true,ready:false},{state:"Finished"},{state:"In play"},{time:"24:00"},{time:"09:01",courtId:"missing"}]){
    const v=attentionFromSnapshots([a],[booking("1"),booking("2",options)],courtEvidence);
    assert.ok(!v.items.some(x=>x.reason==="court-conflict"),JSON.stringify(options));
  }
});
test("two explicit in-play bookings on the same identified court require review without ETA inference",()=>{
  const view=attentionFromSnapshots([div()],[booking("1",{state:"In play"}),booking("2",{state:"In play",time:"10:00"})],courtEvidence);
  assert.deepEqual(view.items.map(x=>x.reason),["court-conflict","court-conflict"]);
  assert.equal(attentionFromSnapshots([div()],[booking("1"),booking("2")],{...courtEvidence,basis:undefined}).conflictCoverage,"not-checked");
});

test("risk tasks target the exact match without leaking server-only evidence",()=>{
  const evidence={...courtEvidence,conflicts:new Map([[JSON.stringify(["a","1"]),"referee-conflict"]])};
  const current=attentionFromSnapshots([div({total:1})],[booking("1")],evidence);
  assert.deepEqual(current.items.map(x=>[x.divisionId,x.matchId,x.reason]),[["a","1","referee-conflict"]]);
  assert.equal("conflicts" in current,false);
  const stale=attentionFromSnapshots([div({total:1})],[booking("1",{revision:3})],evidence);
  assert.deepEqual(stale.items,[]);
  assert.deepEqual(stale.unknownDivisionIds,["a"]);
});


test("the existing confirmed-court task remains available when another risk shares that match",()=>{
  const evidence={...courtEvidence,conflicts:new Map([[JSON.stringify(["a","1"]),"player-conflict"]])};
  const view=attentionFromSnapshots([div()],[booking("1"),booking("2",{time:"09:10"})],evidence);
  assert.deepEqual(view.items.map(x=>[x.matchId,x.reason]),[["1","court-conflict"],["2","court-conflict"]]);
});
