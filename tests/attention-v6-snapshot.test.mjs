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
