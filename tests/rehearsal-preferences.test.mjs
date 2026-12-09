import assert from "node:assert/strict";
import {test} from "node:test";
import {parseRehearsalPreferences,readRehearsalPreferences,keepRehearsalPreferences} from "../src/lib/rehearsal/preferences.ts";

test("rehearsal preferences only restore supported input fields",()=>{
  const result=parseRehearsalPreferences(JSON.stringify({plan:"baseline",mode:"confirmed",minutes:12,rest:0,divisionTiming:false,overlap:true,counts:{singles:8,bad:9999},entries:[{name:"private"}],scores:[11]}));
  assert.deepEqual(result,{plan:"baseline",mode:"confirmed",minutes:12,rest:0,divisionTiming:false,overlap:true,counts:{singles:8}});
  assert.deepEqual(parseRehearsalPreferences("malformed"),{});
});
test("updates retain other fields and do not leak between events",()=>{
  const previous=globalThis.localStorage,memory=new Map();
  Object.defineProperty(globalThis,"localStorage",{value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},configurable:true,writable:true});
  try{
    keepRehearsalPreferences("a",{plan:"two-day",counts:{singles:8},minutes:12});
    keepRehearsalPreferences("a",{rest:7,counts:{doubles:6}});
    assert.deepEqual(readRehearsalPreferences("a").counts,{singles:8,doubles:6});
    assert.equal(readRehearsalPreferences("a").minutes,12);
    assert.equal(readRehearsalPreferences("a").rest,7);
    assert.deepEqual(readRehearsalPreferences("b"),{});
  }finally{Object.defineProperty(globalThis,"localStorage",{value:previous,configurable:true,writable:true});}
});
