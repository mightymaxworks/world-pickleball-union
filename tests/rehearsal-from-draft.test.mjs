import assert from "node:assert/strict";
import {test} from "node:test";
import {draftFixture,mergeRehearsalSettings} from "../src/lib/rehearsal/draft.ts";
import {checkedFix,createRehearsal,projection,replaceSettings,resultsFor} from "../src/lib/rehearsal/session.ts";
import {scanConflicts,timingIssue} from "../src/lib/rehearsal/schedule.ts";
import {playerCapacity} from "../src/lib/rehearsal/player-capacity.ts";
import {absolute} from "../src/lib/rehearsal/schedule.ts";
import {dependencies, resolve, slotId, standings} from "../src/lib/rehearsal/draw.ts";
import { parseScheduleBook } from "../src/lib/scheduling/planner.ts";
import {newDivision} from "../src/lib/events/competition.ts";

const day="2027-06-03",open="10000000-0000-4000-8000-000000000001",mixed="10000000-0000-4000-8000-000000000002";
function source() {
  const plan={id:"baseline",name:"One-day check",days:[day],courts:[{id:"court-1",name:"Red court"},{id:"court-2",name:"Blue court"}],
    windows:[{date:day,court:"court-1",start:540,end:720},{date:day,court:"court-2",start:600,end:690}],
    bookings:[{id:"clinic",name:"Actual clinic",court:"court-1",date:day,start:540,minutes:30}],
    rules:[{division:open,size:3,minutes:25,rest:20,days:[day],preferred:day,start:570,end:720,split:false}],
    placements:[]};
  return {revision:3,plan,book:{plans:[plan]},event:{id:"10000000-0000-4000-8000-000000000099",revision:5,publishedRevision:null,
    draft:{title:"PRIME Masters",date:day,venue:"Actual sports centre",timezone:"Asia/Singapore",activities:[],description:"",
      divisions:[{...newDivision("doubles",open,[]),name:"Open Doubles",format:"round-robin",capacity:4},
        {...newDivision("mixed",mixed,[]),name:"Mixed Doubles",format:"single-elimination",capacity:4}]}}};
}
const timing={minutes:20,rest:15};
const all={[open]:4,[mixed]:4};
test("round robin plus knockout rehearses both stages and advances the top two per group",()=>{
  const draft=source();
  draft.event.draft.divisions=[{...draft.event.draft.divisions[0],format:"pools",capacity:16}];
  draft.plan={...draft.plan,bookings:[],windows:draft.plan.windows.map(w=>({...w,start:480,end:1320})),
    rules:[{...draft.plan.rules[0],start:480,end:1320}]};
  const lab=createRehearsal(draftFixture(draft,timing,{[open]:16}));
  const {draw,schedule}=lab, groupMatches=draw.games.filter(g=>g.group),knockouts=draw.games.filter(g=>!g.group);
  assert.deepEqual(draw.groups.map(g=>[g.entries.length,g.qualify]),Array.from({length:4},()=>[4,2]));
  assert.equal(groupMatches.length,24);
  assert.equal(knockouts.length,7);
  assert.equal(schedule.unplaced.length,0);
  const results=projection(lab), qualified=new Set(draw.groups.flatMap(g=>standings(g,results).slice(0,2).map(s=>s.entry.id)));
  for(const match of knockouts){
    assert.equal(resolve(draw,match.a,new Map()),undefined);
    assert.ok([results.get(match.id).a,results.get(match.id).b].every(e=>qualified.has(e.id)));
    const slot=schedule.slots.get(slotId(match,0));
    assert.equal(slot.day,0);
    assert.ok(dependencies(draw,match).every(id=>{
      const before=schedule.slots.get(slotId(draw.byId.get(id),0));
      return absolute(before)+before.minutes<=absolute(slot);
    }));
  }
  assert.equal(knockouts.at(-1).stage,"Final");
});

test("the hybrid confirmed roster balances uneven groups and does not simulate incomplete divisions",()=>{
  const draft=source();
  draft.event.draft.divisions[0]={...draft.event.draft.divisions[0],format:"pools",capacity:10};
  const entries=Array.from({length:10},(_,i)=>({division:open,id:"pair"+i,players:[{id:i*2+1,label:"A"+i},{id:i*2+2,label:"B"+i}]}));
  const fixture=draftFixture(draft,timing,{}, {entries,pending:1});
  assert.deepEqual(fixture.divisions[0].groups.map(g=>g.length).sort(),[3,3,4]);
  assert.deepEqual(fixture.divisions[1].groups,[]);
  assert.equal(createRehearsal(fixture).draw.games.filter(g=>!g.group).length,5);
  assert.equal(fixture.notes.some(note=>note.includes("private knockout draw")),true);
});
test("one day imports the actual venue, court windows, reservations, formats and field limits",()=>{
  const draft=source(),fixture=draftFixture(draft,timing,all),r=createRehearsal(fixture);
  assert.equal(fixture.entryMode,"expected");
  assert.equal(fixture.name,"PRIME Masters");
  assert.deepEqual(fixture.days,[day]);
  assert.deepEqual(fixture.courts.map(c=>[c.name,c.venue]),[["Red court","Actual sports centre"],["Blue court","Actual sports centre"]]);
  assert.deepEqual(fixture.settings.blocks.map(b=>b.name),["Actual clinic"]);
  assert.equal(r.draw.groups[0].entries.length,4);
  assert.equal(r.draw.groups[0].games.length,6);
  assert.equal(r.draw.games.filter(g=>g.division===mixed).length,3);
  assert.ok([...r.schedule.slots.values()].every(s=>s.day===0&&timingIssue(s,r.settings,1,undefined,r.draw.byId.get(s.game).division)===null));
  assert.ok([...r.schedule.slots.values()].filter(s=>r.draw.byId.get(s.game).division===open).every(s=>s.minutes===25&&s.rest===20));
  assert.throws(()=>draftFixture(draft,timing,{...all,[open]:5}),/supported expected field/);
  assert.throws(()=>draftFixture({...draft,plan:{...draft.plan,days:["2027-06-02"]}},timing,all),/event date/);
  const plain=playerCapacity(fixture,r.draw,r.schedule,r.settings,resultsFor(r),projection(r));
  assert.equal(plain.openMinutes,240);
  const tight=replaceSettings(r,{...r.settings,windows:[{day:0,court:1,start:540,end:595}],courtCount:1,opening:540,closing:595});
  assert.ok(tight.schedule.unplaced.length>0);
  assert.ok([...tight.schedule.slots.values()].every(s=>s.day===0));
});
test("draft handoff keeps only chosen schedule settings and preserves the other plans",()=>{
  const draft=source();
  draft.book={plans:[draft.plan,{...draft.plan,id:"alternative"}]};
  const fixture=draftFixture(draft,timing,all);
  const changed={...fixture.settings,minutes:30,rest:25,blocks:[...fixture.settings.blocks,{day:0,court:2,start:0,end:1440,name:"Test closure"}],
    extraMinutes:{"simulated-score":99},divisionWindows:{...fixture.settings.divisionWindows,[mixed]:{days:[0],start:600,end:700,split:false,minutes:30,rest:25}}};
  const backup=mergeRehearsalSettings(draft,fixture,changed,{courts:true,windows:false,timing:false});
  assert.deepEqual(backup.plans[0].windows.map(w=>w.court),["court-1"]);
  assert.deepEqual(backup.plans[0].rules,draft.plan.rules);
  assert.equal(backup.plans[0].bookings[0].id,"clinic");
  assert.equal(backup.plans[0].timing,undefined);
  assert.deepEqual(backup.plans[1],draft.book.plans[1]);
  const saved=mergeRehearsalSettings(draft,fixture,changed,{courts:false,windows:true,timing:true});
  assert.deepEqual(saved.plans[0].windows,draft.plan.windows);
  assert.deepEqual(saved.plans[0].timing,{minutes:30,rest:25});
  assert.deepEqual(saved.plans[0].rules.find(rule=>rule.division===mixed).days,[day]);
  assert.doesNotMatch(JSON.stringify(saved),/simulated-score|players|score|Test closure/);
});
test("a checked fix removes the named clash without touching the input rehearsal",()=>{
  const draft=source();
  draft.plan={...draft.plan,bookings:[],rules:[],windows:draft.plan.courts.map(c=>({date:day,court:c.id,start:540,end:780}))};
  draft.event.draft.divisions[0].format="single-elimination";
  const roster={pending:1,entries:[
    {division:open,id:"a1",players:[{id:1,label:"Amira"},{id:2,label:"Ben"}]},
    {division:open,id:"a2",players:[{id:3,label:"Chloe"},{id:4,label:"Diego"}]},
    {division:mixed,id:"a3",players:[{id:1,label:"Amira"},{id:5,label:"Lee"}]},
    {division:mixed,id:"a4",players:[{id:6,label:"Kim"},{id:7,label:"Noor"}]},
  ]};
  const r=createRehearsal(draftFixture(draft,timing,{},roster));
  const [a,b]=[...r.schedule.slots.values()];
  const withClash={...r,schedule:{...r.schedule,slots:new Map(r.schedule.slots).set(b.id,{...b,start:a.start,day:a.day,court:2})}};
  const clashes=scanConflicts(withClash.draw,withClash.schedule,resultsFor(withClash),timing.rest);
  assert.equal(clashes[0].kind,"confirmed");
  assert.equal(clashes[0].player,1);
  const fix=checkedFix(withClash,{conflict:clashes[0]});
  assert.ok(fix);
  assert.equal(fix.after.day,0);
  assert.equal(scanConflicts(fix.state.draw,fix.state.schedule,resultsFor(fix.state),timing.rest).length,0);
  assert.equal(withClash.schedule.slots.get(b.id).start,a.start);
  assert.equal(r.fixture.playerLabels[1],"Amira");
  assert.ok(r.fixture.notes[0].includes("pending"));
});
test("suggest a first slot only in existing hours, and do not move kept slots",()=>{
  const r=createRehearsal(draftFixture(source(),timing,all));
  const slot=[...r.schedule.slots.values()].at(-1);
  const unplaced={id:slot.id,game:slot.game,reason:"No court time"};
  const slots=new Map(r.schedule.slots);
  slots.delete(slot.id);
  const next={...r,schedule:{slots,unplaced:[unplaced]}};
  const fix=checkedFix(next,{unplaced});
  assert.ok(fix);
  assert.equal(fix.before,undefined);
  assert.equal(fix.after.day,0);
  assert.equal(fix.state.schedule.unplaced.length,0);
  assert.equal(checkedFix({...r,schedule:{...r.schedule,slots:new Map(r.schedule.slots).set(slot.id,{...slot,pinned:true})}},{unplaced}),null);
});

test("whole-event preview shares two days and courts, preserves holds and reports provisional slots",()=>{
  const draft=source(), next="2027-06-04";
  draft.event.draft.divisions=draft.event.draft.divisions.map((d,i)=>({...d,kind:i?"doubles":"mens-singles",format:"pools",capacity:8}));
  const plan=draft.plan;
  plan.days.push(next);
  plan.windows=plan.days.flatMap(date=>plan.courts.map(c=>({date,court:c.id,start:540,end:date===day?720:1020})));
  plan.rules=draft.event.draft.divisions.map(d=>({division:d.id,size:8,minutes:20,rest:15,days:[],preferred:"",start:0,end:1440,split:true}));
  const before=structuredClone(plan);
  const lab=createRehearsal(draftFixture(draft,timing,{[open]:8,[mixed]:8},undefined,true));
  assert.deepEqual(plan,before);
  assert.equal(lab.schedule.unplaced.length,0);
  assert.equal(lab.schedule.slots.size,30);
  const slots=[...lab.schedule.slots.values()],results=projection(lab);
  assert.deepEqual(new Set(slots.map(s=>s.day)),new Set([0,1]));
  assert.ok(slots.some(s=>lab.draw.byId.get(s.game).pendingDraw));
  for(const match of lab.draw.games.filter(g=>g.pendingDraw)){
    const slot=lab.schedule.slots.get(slotId(match,0));
    for(const id of dependencies(lab.draw,match)){
      const earlier=lab.schedule.slots.get(slotId(lab.draw.byId.get(id),0));
      assert.ok(absolute(earlier)+earlier.minutes+15<=absolute(slot));
    }
  }
  for(const s of slots){
    assert.equal(timingIssue(s,lab.settings,2,undefined,lab.draw.byId.get(s.game).division),null);
    assert.ok(!slots.some(t=>s!==t&&s.day===t.day&&s.court===t.court&&s.start<t.start+t.minutes&&t.start<s.start+s.minutes));
  }
  assert.equal(scanConflicts(lab.draw,lab.schedule,results,15).filter(c=>c.kind==="confirmed").length,0);
  const tight=createRehearsal(draftFixture({...draft,plan:{...plan,windows:[{date:day,court:"court-1",start:570,end:595}]}},
    timing,{[open]:8,[mixed]:8},undefined,true));
  assert.ok(tight.schedule.unplaced.some(s=>/No court time/.test(s.reason)));
  assert.ok(tight.schedule.unplaced.some(s=>/earlier match/.test(s.reason)));
});

test("matching round-robin draft pins stay put and other field sizes retain the court hold",()=>{
  const draft=source();
  draft.plan.rules[0].size=4;
  draft.plan.placements=[{match:open+":4-1-1",date:day,court:"court-1",start:575,pinned:true}];
  const lab=createRehearsal(draftFixture(draft,timing,all));
  const kept=[...lab.schedule.slots.values()].find(s=>s.pinned);
  assert.deepEqual([kept.day,kept.court,kept.start],[0,1,575]);
  const fixture=draftFixture(draft,timing,{...all,[open]:3});
  assert.ok(fixture.settings.blocks.some(b=>b.previewOnly&&b.start===575&&b.end===600));
  const restaged=mergeRehearsalSettings(draft,fixture,fixture.settings,{courts:true,timing:false,windows:false});
  assert.deepEqual(restaged.plans[0].bookings,draft.plan.bookings);
});

test("whole-minute defaults can override individual timing without losing division windows or altering the plan",()=>{
  const draft=source(), timing={minutes:12,rest:7};
  draft.plan.timing=timing;
  assert.deepEqual(parseScheduleBook(draft.book)?.plans[0].timing,timing);
  const lab=createRehearsal(draftFixture(draft,timing,all,undefined,true,false));
  assert.equal(lab.schedule.unplaced.length,0);
  assert.deepEqual(lab.settings.divisionWindows[open],{days:[0],preferred:0,start:570,end:720,minutes:12,rest:7,split:false});
  assert.equal(draft.plan.rules[0].minutes,25);
  assert.ok([...lab.schedule.slots.values()].every(slot=>slot.minutes===12));
  assert.equal(scanConflicts(lab.draw,lab.schedule,projection(lab),7).filter(c=>c.kind==="confirmed").length,0);
  assert.equal(mergeRehearsalSettings(draft,lab.fixture,lab.settings,{timing:true,windows:false,courts:false})?.plans[0].timing.rest,7);
});
