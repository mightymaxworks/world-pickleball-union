import assert from "node:assert/strict";
import {test} from "node:test";
import {creatorText,creatorIssue,creatorGameRule} from "../src/lib/waypoint/creator-messages.ts";
test("creator wizard and scoring labels have Simplified Mandarin presentation without changing English",()=>{
 const labels=["Multi-division tournament","Choose divisions","Division rules","Review tournament","Create draft and plan courts","Venue","Age brackets","Open Singles","Women’s Doubles","Rally to 15","Single elimination","Rotational doubles","Who advances?","Minimum WPU points","Save match rules","Score cap (optional)","Starting scores","When pool points are tied","Request a higher tier"];
 for(const label of labels){assert.equal(creatorText("en",label),label);assert.match(creatorText("zh-Hans",label),/\p{Script=Han}/u,label);}
 assert.equal(creatorText("zh-Hans","Unrecognised server response"),"Unrecognised server response");
 assert.equal(creatorText("zh-Hans","__proto__"),"__proto__");
});
test("known validation preserves organiser-entered division names and numeric limits",()=>{
 const source="测试 A1 needs a capacity of 2 to 64 pairs.";
 assert.equal(creatorIssue("en",source),source);
 assert.equal(creatorIssue("zh-Hans",source),"测试 A1：容量须为 2 至 64 对组合。");
 assert.equal(creatorIssue("zh-Hans","Darren Cup needs a distinct name."),"Darren Cup：名称须与其他组别不同。");
 assert.equal(creatorIssue("zh-Hans","未知赛事 · unexpected upstream message"),"未知赛事 · unexpected upstream message");
});
test("game scoring display preserves target margin cap and mode",()=>{
 const rule={mode:"rally",target:21,margin:2,cap:25};
 assert.equal(creatorGameRule("en","Rally to 21 · win by 2 · cap 25",rule),"Rally to 21 · win by 2 · cap 25");
 assert.equal(creatorGameRule("zh-Hans","unused",rule),"每球得分制 · 21 分 · 净胜 2 分 · 最高 25 分");
});
