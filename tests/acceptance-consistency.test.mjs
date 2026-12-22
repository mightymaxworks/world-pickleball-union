import test from "node:test";
import assert from "node:assert/strict";
import {scopedEntryTarget,teamProgrammeSummary} from "../src/lib/events/acceptance-consistency.ts";
test("a previous division registration request cannot open a form on the newly selected division",()=>{
 assert.equal(scopedEntryTarget("singles","doubles"),undefined);
 assert.equal(scopedEntryTarget("doubles","doubles"),"doubles");
 assert.equal(scopedEntryTarget("singles",undefined),"singles");
 assert.equal(scopedEntryTarget(undefined,"singles"),undefined);
});
test("team desk format and seeded field map exactly to public division fields",()=>{
 assert.deepEqual(teamProgrammeSummary("pools-knockout",6),{format:"pools",capacity:6});
 assert.deepEqual(teamProgrammeSummary("single-elimination",2),{format:"single-elimination",capacity:2});
 assert.deepEqual(teamProgrammeSummary("round-robin",4),{format:"round-robin",capacity:4});
 assert.equal(teamProgrammeSummary("pools-knockout",2),undefined);
 assert.equal(teamProgrammeSummary("round-robin",17),undefined);
 assert.equal(teamProgrammeSummary("single-elimination","2"),undefined);
 assert.equal(teamProgrammeSummary("double-elimination",4),undefined);
});
