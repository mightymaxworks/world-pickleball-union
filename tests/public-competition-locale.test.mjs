import {test} from "node:test";
import assert from "node:assert/strict";
import {publicText,publicDate,publicCount,publicCalendarMonth,publicCalendarCount,publicCalendarDayLabel} from "../src/lib/waypoint/public-messages.ts";
import {creatorIssue} from "../src/lib/waypoint/creator-messages.ts";
test("key stages of a public competition keep English unchanged and translate into Simplified Chinese",()=>{
 const cases=[
 ["See registration options","查看报名选项"],["Enter division","报名此组别"],["Free","免费"],["Accept partner invite","接受搭档邀请"],
 ["Confirmed","已确认"],["Refresh schedule","刷新赛程"],["Match-day schedule","比赛日赛程"],["My tournament entries","我的赛事报名"],
 ["Final placings","最终名次"],["Match outcomes","比赛赛果"],["Copy results link","复制赛果链接"],
 ["WPU acceptance test event · no official ranking points","WPU 验收测试赛事 · 不计入官方排名积分"],
 ];
 for(const [en,zh] of cases){assert.equal(publicText("en",en),en);assert.equal(publicText("zh-Hans",en),zh);}
 assert.equal(publicText("zh-Hans","Synthetic event player 林小明"),"Synthetic event player 林小明");
 assert.equal(publicText("zh-Hans","Unrecognized server diagnostic 123"),"Unrecognized server diagnostic 123");
});
test("date and match count localization preserves actual values and English copy",()=>{
 assert.equal(publicDate("en","2027-01-15","15 Jan 2027"),"15 Jan 2027");
 assert.match(publicDate("zh-Hans","2027-01-15","15 Jan 2027"),/2027.*1.*15/);
 assert.equal(publicCount("en",1,"later"),"1 later match");
 assert.equal(publicCount("en",4,"matching"),"4 matching matches");
 assert.equal(publicCount("zh-Hans",6,"finished"),"6 场已结束比赛");
 assert.match(creatorIssue("zh-Hans","Rotation Fixture is private preparation only. Its competition desk is not ready for publication."),/^Rotation Fixture：仅可私下准备/);
});

test("calendar and public navigation copy, counts and month names localize without changing sporting data",()=>{
 for(const text of ["Find your next event","Host a tournament","Calendar layout","Filter events","City or venue","Month grid","Previous month","Sun","WPU registration open","Visit organiser’s website","Primary navigation","Mobile navigation","Footer navigation","Events calendar","Your workspaces","My Passport","World Pickleball Union home"]){
  assert.equal(publicText("en",text),text);
  assert.match(publicText("zh-Hans",text),/\p{Script=Han}/u,text);
 }
 assert.equal(publicCalendarMonth("en","2027-01"),"January 2027");
 assert.equal(publicCalendarMonth("zh-Hans","2027-01"),"2027年1月");
 assert.equal(publicCalendarCount("en",1),"1 event");
 assert.equal(publicCalendarCount("en",2),"2 events");
 assert.equal(publicCalendarCount("zh-Hans",2),"2 场赛事");
 assert.equal(publicCalendarDayLabel("en",2,"2027-01-16","16 Jan 2027"),"2 events on 16 Jan 2027");
 assert.match(publicCalendarDayLabel("zh-Hans",2,"2027-01-16","16 Jan 2027"),/2027.*1.*16.*2 场赛事/);
});
