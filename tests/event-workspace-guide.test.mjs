import {test} from "node:test";
import assert from "node:assert/strict";
import {workspaceGuide} from "../src/lib/events/workspace-guide.ts";
const home={mode:"prepare",view:"home",hasDivisions:true,published:true,practiceReady:true};
const live={checked:8,pairs:8,pools:2,scheduled:6,matches:6,scored:6,qualifiers:4,published:false,correction:false};
test("the guide follows the workspace without bouncing to the current view",()=>{
  assert.deepEqual(workspaceGuide(home).to,{view:"entries"});
  assert.deepEqual(workspaceGuide({...home,view:"entries"}).to,{view:"draw"});
  assert.deepEqual(workspaceGuide({...home,view:"groups"}).to,{view:"courts"});
  assert.equal(workspaceGuide({...home,view:"courts"}).to,undefined);
});
test("rehearsal and live are distinct, and real edits are not implied",()=>{
  assert.match(workspaceGuide({...home,mode:"rehearse",practiceReady:false}).title,/private rehearsal/);
  assert.match(workspaceGuide({...home,mode:"rehearse",view:"courts"}).detail,/does not move any real match/);
  assert.deepEqual(workspaceGuide({...home,mode:"live",published:false}).to,{mode:"prepare",view:"home"});
});
test("prioritises a score correction or pending knockout over generic progress",()=>{
  assert.deepEqual(workspaceGuide({...home,mode:"live",live:{...live,correction:true}}).to,{view:"results"});
  assert.deepEqual(workspaceGuide({...home,mode:"live",live:{...live,awaitingKnockout:true}}).to,{view:"draw"});
  assert.deepEqual(workspaceGuide({...home,mode:"live",live:{...live,scored:2,scheduled:3}}).to,{view:"courts"});
});
