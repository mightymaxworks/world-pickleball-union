import assert from "node:assert/strict";
import {test} from "node:test";
import {rosterMatches,participantInitials} from "../src/lib/entries/roster-search.ts";
test("name, pinyin and Passport lookup match pair members without changing their identity",()=>{
 const fields=["陈伟 (Chen Wei) / Alex Lee","陈伟","Chen Wei","Alex Lee","WPU-0003"];
 for(const q of ["","陈伟","chen wei","LEE chen","wpu-0003","ＣＨＥＮ"])assert.equal(rosterMatches(q,fields),true,q);
 assert.equal(rosterMatches("unknown",fields),false);
 assert.equal(rosterMatches("wei unknown",fields),false);
 assert.equal(participantInitials("陈伟"),"陈伟");assert.equal(participantInitials("Alex Lee"),"AL");assert.equal(participantInitials(""),"•");
});
