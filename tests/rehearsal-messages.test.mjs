import {test} from "node:test";
import assert from "node:assert/strict";
import {rehearsalText,rehearsalMessage} from "../src/lib/waypoint/rehearsal-messages.ts";
test("rehearsal setup, court recovery, results and guide language is bilingual",()=>{
 for(const label of ["Set up rehearsal","Start rehearsal","Rehearsal · Expected entries","Private copy of Live","Review changes in Live","Save in rehearsal","Preview player record","Nothing goes live.","Selected division is not published yet."]){
  assert.equal(rehearsalText("en",label),label);
  assert.match(rehearsalText("zh-Hans",label),/\p{Script=Han}/u);
 }
 assert.equal(rehearsalText("zh-Hans","Fictional Court A"),"Fictional Court A");
});
test("rehearsal move counts and caps keep original numeric values",()=>{
 assert.equal(rehearsalMessage("zh-Hans","2 matches moved in rehearsal. Live is unchanged."),"演练中已移动 2 场比赛。正式赛程未更改。");
 assert.equal(rehearsalMessage("zh-Hans","Review up to 20 bookings at a time."),"每次最多审核 20 项预留。");
});
