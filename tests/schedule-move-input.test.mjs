import assert from "node:assert/strict";
import {test} from "node:test";
import { allowDrag, bandStarts, readDrag, startDrag } from "../src/lib/scheduling/move-input.ts";
import { courtDropTarget, moveSlots } from "../src/lib/rehearsal/schedule.ts";
import { createRehearsal, projection } from "../src/lib/rehearsal/session.ts";
import { customSample } from "../src/lib/rehearsal/fixture.ts";
import { defaultPlan, drawForPlan, placementOptions, placementIssue } from "../src/lib/scheduling/planner.ts";

function transfer(plainOnly=false) {
 const store=new Map();
 const event={prevented:0,stopped:0, preventDefault(){this.prevented++;},stopPropagation(){this.stopped++;},
  dataTransfer:{get types(){return [...store.keys()]},getData:k=>store.get(k)??"",setData(k,v){if(plainOnly&&k!=="text/plain")throw Error("unsupported");store.set(k,v);},effectAllowed:"none",dropEffect:"none"}};
 return event;
}
test("native transfers accept the intended target, usable with a text-only browser payload",()=>{
 for(const plainOnly of [true,false]) {
  const event=transfer(plainOnly);
  startDrag(event,"slot","open-match-1.0");
  assert.equal(event.dataTransfer.effectAllowed,"move");
  assert.equal(allowDrag(event,"slot"),true);
  assert.equal(event.dataTransfer.dropEffect,"move");
  assert.equal(event.prevented,1);
  assert.equal(readDrag(event,"slot"),"open-match-1.0");
  assert.equal(event.stopped,2);
  assert.equal(readDrag(event,"seed"),undefined);
  assert.equal(event.stopped,2);
  if(!plainOnly)assert.equal(allowDrag(event,"seed"),false);
 }
 const event=transfer();
 startDrag(event,"bracket",0);
 assert.equal(readDrag(event,"bracket"),0);
 event.dataTransfer.setData("application/x-wpu-move-bracket",'wpu-studio-move:{"kind":"bracket","key":99999}');
 assert.equal(readDrag(event,"bracket"),undefined);
 const external=transfer();
 external.dataTransfer.setData("text/plain","A completely different browser drag");
 assert.equal(readDrag(external,"placement"),undefined);
});

test("rehearsal drops only choose checked starts inside the intended court block",()=>{
 const date="2026-12-05";
 const fixture=customSample([{id:"test",kind:"doubles",name:"Pairs",format:"round-robin",capacity:4,entry:{mode:"open"}}],date,2,false);
 const lab=createRehearsal(fixture);
 const anchor=[...lab.schedule.slots.values()].find(s=>s.court===1);
 const blocked={...lab.settings,blocks:[{day:anchor.day,court:2,start:900,end:910,name:"Reserved"}]};
 const band={day:anchor.day,court:2,start:900};
 const checked=courtDropTarget(lab.fixture,lab.draw,lab.schedule,blocked,projection(lab),anchor.id,band,930);
 assert.ok(checked);
 assert.equal(checked.court,2);
 assert.ok(checked.start>=910&&checked.start<930);
 assert.equal(courtDropTarget(lab.fixture,lab.draw,lab.schedule,blocked,projection(lab),anchor.id,band,910),null);
 assert.equal(courtDropTarget(lab.fixture,lab.draw,lab.schedule,blocked,projection(lab),"nonexistent",band,930),null);
 const moved=moveSlots(lab.fixture,lab.draw,lab.schedule,blocked,projection(lab),[anchor.id],checked);
 assert.ok(moved.schedule);
 for(const [id,slot] of lab.schedule.slots)if(id!==anchor.id)assert.deepEqual(moved.schedule.slots.get(id),slot);
});

test("private court board options filter bookings, time bands and closed courts",()=>{
 const date="2026-12-05",plan=defaultPlan(date);
 const [first,...rest]=drawForPlan(plan,[{id:"open",name:"Open",kind:"doubles",format:"round-robin",capacity:4,entry:{mode:"open"}}]).matches;
 const matches=[first,...rest];
 plan.bookings.push({id:"clinic",name:"Clinic",date,court:"court-2",start:540,minutes:15});
 plan.placements.push({match:first.id,date,court:"court-1",start:540,pinned:false});
 const choices=placementOptions(plan,first,matches,{date,court:"court-2",start:540,end:565});
 assert.equal(choices[0].start,555);
 assert.ok(choices.every(x=>x.court==="court-2"&&x.date===date&&x.start<565&&x.pinned&&!placementIssue(plan,first,x,matches)));
 assert.deepEqual(placementOptions(plan,first,matches,{date,court:"court-2",start:540,end:555}),[]);
 assert.deepEqual(placementOptions(plan,first,matches,{date,court:"closed",start:540}),[]);
 assert.deepEqual(bandStarts(1430,1440),[1430,1435]);
 assert.deepEqual(bandStarts(0,1441),[]);
});
