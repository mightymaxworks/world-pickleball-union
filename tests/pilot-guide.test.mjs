import assert from "node:assert/strict";
import { test } from "node:test";
import { pilotGuide } from "../src/lib/events/pilot-guide.ts";

test("singles guidance distinguishes publication, registration, and the entry deadline",()=>{
  const draft={published:false,confirmed:0};
  assert.equal(pilotGuide(draft).action,"entries");
  assert.equal(pilotGuide({...draft,issue:"Select one division"}).action,"setup");
  const page={...draft,published:true};
  assert.equal(pilotGuide({...page,registration:"saved"}).action,"publish");
  assert.equal(pilotGuide({...page,registration:"new"}).title,"Set up free registration");
  assert.equal(pilotGuide({...page,registration:"ready"}).label,"Review opening");
  assert.match(pilotGuide({...page,registration:"open",deadline:"15:00"}).detail,/15:00/);
  assert.equal(pilotGuide({...page,registration:"paused"}).title,"Entries are paused");
  assert.equal(pilotGuide({...page,registration:"closed"}).action,undefined);
});

test("guide advances on saved match-day state and only completes after a current receipt",()=>{
  const page={published:true,registration:"closed",confirmed:3};
  const empty={locked:false,total:0,missingCourts:0,missingScores:0,rehearsal:"unavailable",live:false,published:false,correction:false,signed:false};
  const flow=(progress)=>pilotGuide({...page,progress:{...empty,...progress}});
  assert.equal(flow({}).action,"check-in");
  assert.equal(flow({locked:true,total:3,missingCourts:3}).action,"courts");
  const scheduled={locked:true,total:3,missingScores:3,rehearsal:"pending"};
  assert.equal(flow(scheduled).action,"rehearse");
  assert.equal(flow({...scheduled,rehearsal:"complete"}).title,"Review Go Live");
  const live={...scheduled,live:true};
  assert.equal(flow(live).action,"matches");
  const scored={...live,missingScores:0};
  assert.equal(flow(scored).title,"Publish verified results");
  assert.equal(flow({...scored,awaitingKnockout:true}).action,"draw");
  assert.equal(flow({...scored,published:true,anotherDivisionBlocked:true}).title,"Finish the remaining divisions");
  assert.equal(flow({...scored,published:true}).title,"Sign off the tournament");
  assert.equal(flow({...scored,published:true,correction:true}).title,"Review and publish the correction");
  assert.equal(flow({...scored,published:true,signed:true}).title,"Tournament signed off");
});
