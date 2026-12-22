import assert from "node:assert/strict";
import {test} from "node:test";
import {entryText,entryMessage} from "../src/lib/waypoint/entry-messages.ts";
test("entry settings, statuses and destructive confirmations localise without changing English",()=>{
 for(const label of ["Registration settings","Entry deadline date","Entry fee","Cancellation terms","Confirm and open registration","Withdraw entry","Confirm withdrawal","Create replacement invitation","Waiting for partner","Waitlisted","Confirmed","Checkout in progress","Remove this unused registration? Its saved settings will be available to edit."]){
  assert.equal(entryText("en",label),label);
  assert.match(entryText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
});
test("registration messages keep names and counts intact",()=>{
 const opened="Registration opened for Harbour Fictional A1.";
 assert.equal(entryMessage("zh-Hans",opened),"Harbour Fictional A1 已开放报名。");
 assert.equal(entryMessage("en",opened),opened);
 assert.equal(entryMessage("zh-Hans","3 division setups saved."),"已保存 3 个组别的报名设置。");
 assert.equal(entryMessage("zh-Hans","unexpected server issue"),"unexpected server issue");
});
