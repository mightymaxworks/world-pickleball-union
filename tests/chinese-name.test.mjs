import assert from "node:assert/strict";
import test from "node:test";
import { rosterPlayerName } from "../src/lib/entries/chinese-name.ts";

test("formats Chinese names surname first with Hanyu Pinyin in brackets",()=>{
  const details={firstName:"小明",lastName:"王",gender:null,birthDate:null};
  assert.equal(rosterPlayerName({name:"小明 王",details}).displayName,"王小明 (Wang Xiaoming)");
  assert.equal(rosterPlayerName({name:"歐陽娜娜"}).displayName,"歐陽娜娜 (Ouyang Nana)");
  assert.equal(rosterPlayerName({name:"單小明"}).displayName,"單小明 (Shan Xiaoming)");
  assert.equal(rosterPlayerName({name:"吕欣安"}).displayName,"吕欣安 (Lü Xin'an)");
  assert.equal(rosterPlayerName({name:"Alex Tan"}).displayName,"Alex Tan");
  assert.equal(rosterPlayerName({name:"歐陽娜娜",pinyinOverride:"Au Yeung Nana"}).displayName,"歐陽娜娜 (Au Yeung Nana)");
  assert.equal(rosterPlayerName({name:"歐陽娜娜",pinyinOverride:""}).displayName,"歐陽娜娜 (Ouyang Nana)");
});
