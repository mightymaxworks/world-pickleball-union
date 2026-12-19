import assert from "node:assert/strict";
import test from "node:test";
import {sharePlacementGroups,wrapPosterText} from "../src/lib/tournaments/result-share-layout.ts";

test("only actual placings and joint ranks appear; bronze is never inferred",()=>{
  assert.deepEqual(sharePlacementGroups([{place:1,name:"A"},{place:1,name:"B"},{place:2,name:"C"}]),[
    {place:1,names:["A","B"],label:"Joint first"},{place:2,names:["C"],label:"Runner-up"}]);
  assert.deepEqual(sharePlacementGroups([{place:1,name:"Team A"}],true),[{place:1,names:["Team A"],label:"Team champion"}]);
  assert.deepEqual(sharePlacementGroups([]),[]);
});
test("poster wrapping preserves every grapheme, long CJK names and words",()=>{
  const len=s=>[...new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(s)].length;
  for(const value of ["張怡安王美玲 (Zhang Yi An Wang Mei Ling)","Superlongnamewithoutspaces","Álex 王小明 / Jordan Partner"]){
    const lines=wrapPosterText(value,8,len);
    assert.ok(lines.every(line=>len(line)<=8));
    assert.equal(lines.join("").replace(/\s/g,""),value.replace(/\s/g,""));
  }
});
