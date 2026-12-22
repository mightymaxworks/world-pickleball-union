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
