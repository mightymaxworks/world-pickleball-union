import test from "node:test";
import assert from "node:assert/strict";
import {rehearsalCourtText,rehearsalDayOption,rehearsalSlotSummary} from "../src/lib/waypoint/rehearsal-court-messages.ts";
import {studioStatusText} from "../src/lib/waypoint/studio-messages.ts";
test("private multi-division schedule uses the selected locale without changing counts or names",()=>{
  assert.equal(rehearsalSlotSummary("en",42,42,3,2),"42 of 42 court slots placed across 3 divisions and 2 days. Nothing goes live.");
  assert.equal(rehearsalSlotSummary("zh-Hans",42,42,3,2),"已安排 42/42 场次，涵盖 3 个组别、2 天。不影响正式比赛。");
  assert.match(rehearsalDayOption("zh-Hans","2027-01-16",42),/42 场次$/);
  assert.equal(rehearsalDayOption("en","2027-01-16",42),"Sat 16 Jan · 42 slots");
  for(const label of ["Schedule preview","Schedule fits","Schedule checks","Timing used","Court scope","Edit court hours or timing","Schedule needs attention"]){
    assert.equal(rehearsalCourtText("en",label),label);
    assert.match(rehearsalCourtText("zh-Hans",label),/\p{Script=Han}/u);
  }
  assert.equal(rehearsalCourtText("zh-Hans","Test Court 3"),"Test Court 3");
});
test("workspace's generated progress strings are translated without touching unknown or user-authored values",()=>{
  const original="4 practice entries · 1 pools · 0 court issues · 0 practice scores";
  assert.equal(studioStatusText("en",original),original);
  assert.equal(studioStatusText("zh-Hans",original),"演练报名 4 · 小组 1 · 场地问题 0 · 演练比分 0");
  assert.equal(studioStatusText("zh-Hans","0 practice scores"),"0 演练比分");
  assert.equal(studioStatusText("zh-Hans","Practice checked"),"演练检查完成");
  assert.equal(studioStatusText("zh-Hans","Test Court 3"),"Test Court 3");
  assert.equal(studioStatusText("zh-Hans","constructor"),"constructor");
});

test("private rehearsal action and scoring controls are localised",()=>{
 for(const label of ["Start match","Enter score","Correct score","Correct a score","Pool scores locked","Rehearsal match formats","Why is the format locked?","Change rehearsal format","Private rehearsal · Match","Undo last change","View updated standings","Score saved · Standings and progress updated."]){
  assert.equal(rehearsalCourtText("en",label),label);
  assert.match(rehearsalCourtText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
});
