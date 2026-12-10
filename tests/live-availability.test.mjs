import {test} from "node:test";
import assert from "node:assert/strict";
import {newDivision} from "../src/lib/events/competition.ts";
import {divisionLiveAvailability} from "../src/lib/tournaments/live-availability.ts";

const standard=newDivision("doubles","division",[]);
const take=(options,settings)=>divisionLiveAvailability({...standard,...options},settings);
test("new divisions default to a supported format without changing the saved rules on old events",()=>{
  assert.equal(standard.format,"pools");
  assert.equal(take({}).status,"supported");
  for(const format of ["double-elimination","single-elimination"])
    assert.deepEqual([take({format}).status,take({format}).fix],["rehearsal-only","draw"]);
  assert.equal(take({kind:"team"}).status,"rehearsal-only");
});
test("availability explains the exact capacity, fee and singles checks before opening Live",()=>{
  assert.match(take({capacity:65}).reason,/4 to 64 pairs/);
  assert.match(take({format:"round-robin",capacity:17}).reason,/3 to 16 pairs/);
  assert.equal(take({format:"round-robin"},{fee:100}).fix,"entries");
  assert.equal(take({format:"pools"},{fee:100}).status,"supported");
  assert.equal(take({kind:"mens-singles"},{singlesLive:false}).status,"rehearsal-only");
  assert.equal(take({kind:"mens-singles"},{singlesLive:true}).status,"supported");
  assert.equal(take({kind:"mens-singles"}).status,"setup-required");
});
