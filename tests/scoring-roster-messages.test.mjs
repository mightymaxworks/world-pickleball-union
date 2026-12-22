import {test} from "node:test";
import assert from "node:assert/strict";
import {scoringRosterText} from "../src/lib/waypoint/scoring-roster-messages.ts";
import {entryMessage} from "../src/lib/waypoint/entry-messages.ts";
test("roster, Passport linkage and result correction labels are bilingual",()=>{
 for(const key of ["Save score","Save score as played","Save correction","Correction reason","Rules actually played","Walkover","Best of three","First Name","Last Name","Pinyin spelling","Download Excel template","Confirm roster import","Private claim link","Revoke Passport claim"]){
  assert.equal(scoringRosterText("en",key),key);
  assert.match(scoringRosterText("zh-Hans",key),/\p{Script=Han}/u,key);
 }
 assert.equal(scoringRosterText("zh-Hans","Fictional Player 01"),"Fictional Player 01");
 assert.equal(scoringRosterText("zh-Hans","11–7"),"11–7");
 assert.equal(entryMessage("zh-Hans","8 players imported into Synthetic Division."),"已将 8 名球员 导入 Synthetic Division。");
});
