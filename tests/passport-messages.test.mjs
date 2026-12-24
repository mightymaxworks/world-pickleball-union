import test from "node:test";
import assert from "node:assert/strict";
import {passportText,passportMessage,unreadPassportCount} from "../src/lib/waypoint/passport-messages.ts";
test("Passport localizes interface, keeps user-authored text and protects unknown errors",()=>{
 for(const [english,chinese] of [["Player Passport","球员护照"],["My updates","我的消息"],["Save changes","保存更改"],["Make profile private","将资料设为私密"],["Claim a tournament result","认领比赛成绩"]]){
  assert.equal(passportText("en",english),english);
  assert.equal(passportText("zh-Hans",english),chinese);
 }
 assert.equal(passportText("zh-Hans","Alvin Goh"),"Alvin Goh");
 assert.equal(passportMessage("zh-Hans","Enter a display name of up to 160 characters."),"请输入不超过 160 个字符的显示姓名。");
 assert.equal(passportMessage("zh-Hans","arbitrary diagnostic"),"操作失败，请重试。");
});
test("Recent account-scoped unread count is bounded and consistent",()=>{
 assert.equal(unreadPassportCount({version:1,notices:[{read:false},{read:true}],unread:1}),1);
 assert.equal(unreadPassportCount({version:1,notices:[],unread:0}),0);
 for(const bad of [null,{version:2,notices:[],unread:0},{version:1,notices:[null],unread:0},{version:1,notices:[{read:"false"}],unread:1},{version:1,notices:[{read:false}],unread:0},{version:1,notices:Array(51).fill({read:false}),unread:51}])assert.equal(unreadPassportCount(bad),null);
});
