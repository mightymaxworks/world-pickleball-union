import {test} from "node:test";
import assert from "node:assert/strict";
import {teamText,teamMessage} from "../src/lib/waypoint/team-messages.ts";
test("team setup, captain, substitution, timing, publication and whole-event signoff copy supports both locales",()=>{
 for(const key of ["Team event setup","Teams and check-in","Choose captain","Generate team draw","Confirm lineup lock","Approve substitution","Verify tie result","Review team results","Confirm publication","Estimate event timing","Event closeout","Sign off event","Download signed receipt"]){
  assert.equal(teamText("en",key),key);
  assert.match(teamText("zh-Hans",key),/\p{Script=Han}/u,key);
 }
 assert.equal(teamMessage("zh-Hans","3 matches need courts · 1 score missing"),"3 场比赛待安排场地 · 1 场比赛缺少比分");
 assert.equal(teamText("zh-Hans","Team Harbour"),"Team Harbour");
});
