import test from "node:test";
import assert from "node:assert/strict";
import {myNextMatch,previousTimeFor} from "../src/lib/tournaments/next-match-card.ts";
import {emptyDraft,parseDraft,publicProgramme} from "../src/lib/events/model.ts";

const now=Date.parse("2026-12-27T00:00:00Z");
const booking=(key,rest={})=>({key,date:"2026-12-27",time:"12:00",court:"Court 1",timezone:"Asia/Singapore",event:"Test Open",division:key,slug:"test-open",active:false,...rest});

test("one next booking across divisions, ordered by actual venue start",()=>{
  const east=booking("Doubles",{timezone:"Asia/Tokyo",time:"12:15"});
  const west=booking("Singles",{timezone:"Asia/Thimphu",time:"10:45"});
  assert.equal(myNextMatch([west,east],now)?.key,"Doubles");
  assert.equal(myNextMatch([east,{...west,active:true}],now)?.key,"Singles");
  assert.equal(myNextMatch([booking("Yesterday",{date:"2026-12-26"}),west],now)?.key,"Singles");
  assert.equal(myNextMatch([booking("bad",{timezone:"Not/A_Zone"})],now),undefined);
});

test("nonexistent daylight saving starts are ignored and repeated starts use the first occurrence",()=>{
  const local=booking("Local",{timezone:"America/New_York",date:"2026-03-08",time:"02:30"});
  assert.equal(myNextMatch([local],Date.parse("2026-03-08T00:00:00-05:00")),undefined);
  const repeated={...local,date:"2026-11-01",time:"01:30"};
  const uk=booking("Away",{timezone:"Europe/London",date:repeated.date,time:"06:00"});
  assert.equal(myNextMatch([uk,repeated],Date.parse("2026-11-01T00:00:00-04:00"))?.key,"Local");
});

test("only show a change that matches the selected current booking",()=>{
  const current=booking("Teams");
  const before={date:current.date,time:"11:40",court:"Court 2"};
  assert.deepEqual(previousTimeFor(current,[{before,after:{...current,time:"12:10"}},{before,after:current}]),before);
  assert.equal(previousTimeFor(current,[{before,after:{...current,time:"12:10"}}]),undefined);
  assert.equal(previousTimeFor(current,[{before:current,after:current}]),undefined);
});

test("public team names are opt-in, carried in the published programme, and default off",()=>{
  const draft=emptyDraft();
  assert.equal(publicProgramme(parseDraft(draft)).showPublicTeamNames,undefined);
  assert.equal(publicProgramme(parseDraft({...draft,showPublicTeamNames:false})).showPublicTeamNames,undefined);
  assert.equal(publicProgramme(parseDraft({...draft,showPublicTeamNames:true})).showPublicTeamNames,true);
  assert.equal(parseDraft({...draft,showPublicTeamNames:"true"}),null);
});

import {publishedMatchHref,publishedMatchCode} from "../src/lib/tournaments/published-match-link.ts";
test("deep link resolves one exact published booking and nothing private or stale",()=>{
 const current={...booking("Singles"),matchCode:"WPU-EXACT-1"};
 const row={...current,status:"scheduled"};
 assert.equal(publishedMatchHref("test-open",current,[row]),"/events/test-open?view=courts&match=WPU-EXACT-1#match-day");
 assert.equal(publishedMatchHref("test-open",current,[{...row,matchCode:"wpu-exact-1"}]),"/events/test-open?view=courts&match=wpu-exact-1#match-day");
 for(const rows of [[],[{...row,time:"12:20"}],[{...row,court:"Court 2"}],[{...row,date:"2026-12-28"}],[{...row,status:"complete"}],[row,row],[{...row,matchCode:"WPU-EXACT-10"}]])assert.equal(publishedMatchHref("test-open",current,rows),undefined);
 assert.equal(publishedMatchCode("WPU-EXACT-1"),"WPU-EXACT-1");
 for(const value of ["x&view=other","<script>","a".repeat(161),["WPU-EXACT-1"],null])assert.equal(publishedMatchCode(value),undefined);
});
