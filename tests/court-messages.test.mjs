import assert from "node:assert/strict";
import {test} from "node:test";
import {courtText,courtMessage} from "../src/lib/waypoint/court-messages.ts";
test("court planning, publication and launch vocabulary supports both locales",()=>{
 for(const label of ["Plan courts and matches","Days & courts","Add court","Save venue courts","Saving plan…","Venue courts saved","Schedule visibility","Preview detailed fixtures","Publish provisional programme","Court timeline","Awaiting verification","Review Go Live","I’m ready to allow live match play.","Review the practice court schedule","First division"]){
  assert.equal(courtText("en",label),label);
  assert.match(courtText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
 assert.equal(courtText("zh-Hans","unknown diagnostic"),"unknown diagnostic");
 assert.equal(courtText("zh-Hans","__proto__"),"__proto__");
});
test("court move feedback retains court names, start time and numeric counts",()=>{
 const move="Match moved to Court A · 北馆 at 09:15.";
 assert.equal(courtMessage("en",move),move);
 assert.equal(courtMessage("zh-Hans",move),"比赛已移至 Court A · 北馆，时间 09:15。");
 assert.equal(courtMessage("zh-Hans","Schedule generated. 13 matches weren’t placed in this pass."),"赛程已生成，本次有 13 场比赛未安排。");
 assert.equal(courtMessage("zh-Hans","New Court added to the private plan."),"New Court 已添加至私密计划。");
 assert.equal(courtMessage("zh-Hans","Couldn’t undo: Overlaps a scheduled match."),"无法撤销：与已安排的比赛重叠。");
});
test("rotation planning and reservation prompts are translated without changing English or user-provided names",()=>{
 for(const label of ["Rotation match timing","Save match timing","Match timing saved","Private rotation preview","No repeated partners.","Suggest court times","Refresh court choices","Set the match duration and rest time on the court plan.","Confirm private reservations","Courts reserved privately.","Release unstarted reservations"]){
  assert.equal(courtText("en",label),label);
  assert.match(courtText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
 assert.equal(courtText("zh-Hans","Fictional Player 01"),"Fictional Player 01");
});

test("rotation score and publication errors translate without changing raw server diagnostics",()=>{
 for(const label of ["Complete all matches before publishing final results.","Complete all matches in this division before publishing final results.","A completed match and a correction reason are required.","Enter a completed match using the configured scoring rules.","Results changed. Nothing was published."]){
  assert.equal(courtMessage("en",label),label);
  assert.match(courtMessage("zh-Hans",label),/\p{Script=Han}/u,label);
 }
 assert.equal(courtMessage("zh-Hans","Complete all matches before publishing final results."),"请完成所有比赛后再发布最终赛果。");
 assert.equal(courtMessage("zh-Hans","Unknown diagnostic 1234"),"Unknown diagnostic 1234");
});

test("court advisory, delay and schedule helper translate application-owned instructions",()=>{
 for(const label of ["Court recommendation","How much time do you need?","Preview delay","Checked alternatives","Confirm match change","Review suggested schedule","Assign court","Matches that still need a court","Keep the original booking if anyone hasn’t agreed. No early walkover."]){
  assert.equal(courtMessage("en",label),label);
  assert.match(courtMessage("zh-Hans",label),/\p{Script=Han}/u,label);
 }
});

test("shared court start map localises timeline heading, legend and accessible court control",()=>{
 for(const label of ["Start times across courts","A dot marks a scheduled start. A block shows a booked time window. Select a court for match details.","Show schedule for","Upcoming","In play","Finished"]){
  assert.equal(courtText("en",label),label);
  assert.match(courtText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
 assert.equal(courtText("zh-Hans","Court 1"),"Court 1");
});
