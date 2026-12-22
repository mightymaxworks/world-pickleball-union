import {test} from "node:test";
import assert from "node:assert/strict";
import {roleText,roleMessage,roleOutcome} from "../src/lib/waypoint/role-messages.ts";
import {lineupDeadlineText} from "../src/lib/team-events/lineup-deadline-display.ts";

test("captain, official and organiser access vocabulary is bilingual",()=>{
 for(const text of ["Choose lineup","Submit lineup","Waiting for organiser review","Choose reserve","My matches","Start match","Court free · Score needed","Retry saved score","Point by point","Send score for verification","Running late","Scoring rules differ","Recruitment opened.","No workspace assigned."]){
   assert.equal(roleText("en",text),text);
   assert.match(roleText("zh-Hans",text),/\p{Script=Han}/u,text);
 }
 assert.equal(roleText("zh-Hans","Unrecognized message"),"Unrecognized message");
 assert.equal(roleText("zh-Hans","Any-Pair Doubles · All Ages"),"不限性别组合双打 · 不限年龄");
});
test("translation preserves scores, limits, and user-created names",()=>{
 const text="Fill every player position in Mixed Doubles · 35+.";
 assert.equal(roleMessage("en",text),text);
 assert.equal(roleMessage("zh-Hans",text),"请为混合双打 · 35+选择所有出场球员。");
 assert.equal(roleMessage("zh-Hans","You joined Team A."),"您已加入 Team A。");
 assert.equal(roleMessage("zh-Hans","李明 exceeds the 2-match appearance limit."),"李明 超过 2 场的出场限制。");
 assert.equal(roleOutcome("zh-Hans","2–1 in games · 11–7, 8–11, 11–2"),"2–1 局 · 11–7, 8–11, 11–2");
});
test("localised deadlines retain device and venue time zones",()=>{
 const time="2026-12-21T12:00:00.000Z";
 const english=lineupDeadlineText(time,"Asia/Shanghai","UTC","en");
 const chinese=lineupDeadlineText(time,"Asia/Shanghai","UTC","zh-Hans");
 assert.match(english,/12:00.*Your time.*UTC.*20:00.*venue time.*Asia\/Shanghai/);
 assert.match(chinese,/12:00.*您的时间.*UTC.*20:00.*场馆当地时间.*Asia\/Shanghai/);
 assert.match(lineupDeadlineText(time,"Asia/Shanghai","Asia/Shanghai","zh-Hans"),/您的时间 \/ 场馆当地时间/);
 assert.equal(lineupDeadlineText("invalid",undefined,"UTC","zh-Hans"),"截止时间不可用");
});
