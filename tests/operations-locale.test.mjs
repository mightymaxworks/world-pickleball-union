import test from "node:test";
import assert from "node:assert/strict";
import {operationLabels,operationText,operationError,operationCourt,operationPool,operationRankLabel,scoredCount} from "../src/lib/waypoint/operations-messages.ts";
import {courtText} from "../src/lib/waypoint/court-messages.ts";
import {liveText} from "../src/lib/waypoint/live-messages.ts";
import {creatorText} from "../src/lib/waypoint/creator-messages.ts";
test("all new operational labels are Chinese only, with unchanged English",()=>{
 for(const [key,value] of Object.entries(operationLabels)){
  assert.match(value,/\p{Script=Han}/u,key);
  assert.equal(operationText("en",key),key);
  assert.equal(operationText("zh-Hans",key),value);
 }
 assert.equal(courtText("zh-Hans","Checking…"),"正在检查…");
 assert.equal(liveText("zh-Hans","Match result"),"比赛赛果");
 assert.equal(creatorText("zh-Hans","Save rehearsal format"),"保存演练赛制");
});
test("generated labels translate without changing IDs, player names or custom venue labels",()=>{
 assert.equal(operationPool("zh-Hans","Pool A"),"A 组");
 assert.equal(operationPool("zh-Hans","Harbour Pool A"),"Harbour Pool A");
 assert.equal(operationPool("en","Pool A"),"Pool A");
 assert.equal(operationCourt("zh-Hans","Court 7"),"7 号场地");
 assert.equal(operationCourt("zh-Hans","Manshi Centre Court"),"Manshi Centre Court");
 assert.equal(scoredCount("zh-Hans",3,4),"已录入 3/4 场比分");
 assert.equal(scoredCount("en",3,4),"3 of 4 scored");
 assert.equal(operationRankLabel("zh-Hans","Eliminated · top 16"),"淘汰 · 前 16 名");
});
test("operation failures remain explicit, including unknown technical error details",()=>{
 const unknown="Unknown upstream booking failure";
 assert.equal(operationError("en",unknown),unknown);
 assert.match(operationError("zh-Hans",unknown),/刷新.*重试/);
 assert.doesNotMatch(operationError("zh-Hans",unknown),/Unknown upstream/);
 assert.equal(operationError("zh-Hans","No checked booking was returned. Try again."),"未获得已检查的球场预约，请重试。");
 assert.equal(operationError("zh-Hans","A player needs more rest after their last match. Earliest start: 2027-01-16T04:00:00.000Z."),"球员上一场比赛后的休息时间不足。最早可开赛时间（UTC）：2027-01-16 04:00:00.000。");
});
