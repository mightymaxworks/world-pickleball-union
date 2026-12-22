import {test} from "node:test";
import assert from "node:assert/strict";
import {liveText} from "../src/lib/waypoint/live-messages.ts";
test("match desk, check in, draw, standings and shared court controls have bilingual UI copy",()=>{
 for(const key of ["Save check-in","Generate draw","Number of pools","Pool assignments","Swap places","Save draw changes","Total point difference","Knockout ladder","Enter score","Correct a score","Score review requests","Assign official","Review whole event","Open match","Save score"]){
  assert.equal(liveText("en",key),key);
  assert.match(liveText("zh-Hans",key),/\p{Script=Han}/u,key);
 }
 assert.equal(liveText("zh-Hans","Wang Xiaoming"),"Wang Xiaoming");
 assert.equal(liveText("zh-Hans","R1-M1"),"R1-M1");
});
