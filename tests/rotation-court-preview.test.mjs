import assert from 'node:assert/strict';
import {test} from 'node:test';
import {previewRotationCourtBookings,recommendRotationCourtBookings} from '../src/lib/tournaments/rotation-court-preview.ts';
import {createRotationRun,changeRotationRun} from '../src/lib/tournaments/rotation-run.ts';
import {defaultPlan} from '../src/lib/scheduling/planner.ts';
import {passportSource,unknownImported} from '../src/lib/scheduling/participant-overlap.ts';

const date='2027-01-02';
function fixture(){
 const run=createRotationRun({players:Array.from({length:8},(_,i)=>'p'+i),courts:2,rounds:3},
    {bestOf:1,settings:{mode:'rally',target:11,margin:2}}).run;
 const plan=defaultPlan(date);plan.timing={minutes:20,rest:10};
 const roster=run.players.map(id=>({id,source:'passport',person:'person-'+id}));
 const slots=run.rounds.flatMap(r=>r.matches.map(m=>({fixture:m.id,date,start:540+(r.number-1)*30})));
 return {division:'rot',run,plan,courtIds:['court-1','court-2'],roster,slots,peers:[],timezone:'Asia/Singapore'};
}
const peer=(overrides={})=>({id:'other',division:'singles',date,court:'Court 1',courtId:'court-1',start:540,minutes:20,rest:10,
  status:'scheduled',players:['someone',passportSource],...overrides});
test('maps rotation slots to actual stable event court IDs and canonical person identities without modifying inputs',()=>{
 const x=fixture(),snapshot=structuredClone(x),r=previewRotationCourtBookings(x);
 assert.equal(r.status,'ready');assert.equal(r.applyEligible,false);assert.equal(r.bookings.length,6);
 assert.deepEqual(x,snapshot);
 assert.equal(r.bookings[0].id,'R1-M1');
 assert.ok(r.bookings[0].players.includes(passportSource));
 assert.equal(r.bookings[0].courtId,x.courtIds[x.run.rounds[0].matches[0].court-1]);
});
test('rejects reserved, unknown, duplicate and closed courts',()=>{
 for(const edit of [x=>x.courtIds=['court-1','court-1'],x=>x.courtIds=['missing','court-2'],
   x=>x.plan.windows=[],x=>x.plan.bookings.push({id:'reserved',name:'Clinic',date,court:'court-1',start:540,minutes:20}),
   x=>x.slots.pop(),x=>x.slots[0].start=1439]){
   const x=fixture();edit(x);assert.equal(previewRotationCourtBookings(x).status,'invalid');
 }
});
test('existing court, cross-division person, unknown imported and referee conflicts reuse the shared rules',()=>{
 const x=fixture();const r=previewRotationCourtBookings(x);const match=r.bookings[0];const person=match.players.find(p=>p!==passportSource);
 const other=match.courtId==='court-1'?'court-2':'court-1';
 // Move only one booked fixture's peer to a court outside the rotation by adding a real third court.
 x.plan.courts.push({id:'court-3',name:'Court 3'});x.plan.windows.push({date,court:'court-3',start:540,end:1020});
 for(const p of [peer({courtId:match.courtId,court:match.court}),peer({courtId:'court-3',court:'Court 3',players:[person,passportSource]}),
   peer({courtId:'court-3',court:'Court 3',players:[unknownImported]}),
   peer({courtId:'court-3',court:'Court 3',official:{account:'ref',person}})]){
   x.peers=[p];assert.equal(previewRotationCourtBookings(x).status,'invalid');
 }
 x.peers=[peer({courtId:'court-3',court:'Court 3',start:720})];
 assert.equal(previewRotationCourtBookings(x).status,'ready');
});
test('ordered rounds and actual rest remain mandatory',()=>{
 const x=fixture();x.slots.filter(s=>s.fixture.startsWith('R2')).forEach(s=>s.start=560);
 assert.match(previewRotationCourtBookings(x).reason,/rest/i);
 x.slots.filter(s=>s.fixture.startsWith('R2')).forEach(s=>s.start=539);
 assert.equal(previewRotationCourtBookings(x).status,'invalid');
});
test('duplicate cross-source person and unknown legacy court cannot be silently accepted',()=>{
 const x=fixture();x.roster[1]={id:x.roster[1].id,source:'organiser',key:'guest',person:x.roster[0].person};
 assert.match(previewRotationCourtBookings(x).reason,/once/i);
 const y=fixture();y.peers=[peer({court:'Court 8',courtId:undefined})];
 assert.match(previewRotationCourtBookings(y).reason,/linked/i);
});
test('never previews changes to a started rotation or an already scheduled division',()=>{
 const x=fixture();x.run=changeRotationRun(x.run,1,{action:'start',fixture:'R1-M1'}).run;
 assert.match(previewRotationCourtBookings(x).reason,/unstarted/i);
 const y=fixture();y.peers=[peer({division:'rot'})];
 assert.match(previewRotationCourtBookings(y).reason,/already/i);
});
test('completed peer recovery uses the actual finish timestamp, and legacy names resolve to stable courts',()=>{
 const x=fixture();const match=previewRotationCourtBookings(x).bookings[0];
 const person=match.players.find(p=>p!==passportSource);
 x.plan.courts.push({id:'court-3',name:'Court 3'});x.plan.windows.push({date,court:'court-3',start:480,end:1020});
 x.peers=[peer({court:'Court 3',courtId:undefined,start:480,status:'complete',finishedAt:'2027-01-02T00:55:00Z',players:[person,passportSource]})];
 assert.match(previewRotationCourtBookings(x).reason,/rest/i);
 x.peers[0].finishedAt='2027-01-02T00:45:00Z';
 assert.equal(previewRotationCourtBookings(x).status,'ready');
});

test('recommends earliest simultaneous rounds, respecting rest and odd-minute reserved court activity',()=>{
 const x=fixture();x.plan.bookings.push({id:'clinic',name:'Clinic',date,court:'court-1',start:540,minutes:23});
 const before=structuredClone(x),r=recommendRotationCourtBookings(x);
 assert.equal(r.status,'ready');assert.equal(r.applyEligible,false);
 assert.deepEqual(r.bookings.map(b=>b.start),[563,563,593,593,623,623]);
 assert.deepEqual(recommendRotationCourtBookings(x),r);assert.deepEqual(x,before);
 assert.equal(previewRotationCourtBookings({...x,slots:r.bookings.map(b=>({fixture:b.id,date:b.date,start:b.start}))}).status,'ready');
});
test('recommendation moves the entire round around cross-division players, official duties and actual recovery',()=>{
 const x=fixture();const first=previewRotationCourtBookings(x).bookings[0];
 const person=first.players.find(p=>p!==passportSource);
 x.plan.courts.push({id:'court-3',name:'Court 3'});x.plan.windows.push({date,court:'court-3',start:480,end:1020});
 x.peers=[peer({courtId:'court-3',court:'Court 3',players:[person,passportSource],start:540}),
   peer({id:'duty',courtId:'court-3',court:'Court 3',start:570,official:{account:'ref',person}})];
 assert.equal(recommendRotationCourtBookings(x).bookings[0].start,600);
 x.peers=[peer({courtId:'court-3',court:'Court 3',start:480,status:'complete',finishedAt:'2027-01-02T00:55:00Z',players:[person,passportSource]})];
 assert.equal(recommendRotationCourtBookings(x).bookings[0].start,545);
});
test('recommendation crosses event days, does not invent courts or ignore unresolved placements',()=>{
 const x=fixture(),next='2027-01-03';x.plan.days.push(next);
 x.plan.windows.forEach(w=>w.end=560);
 x.plan.windows.push(...x.plan.courts.map(c=>({court:c.id,date:next,start:540,end:650})));
 const r=recommendRotationCourtBookings(x);
 assert.equal(r.status,'ready');assert.deepEqual(r.bookings.map(b=>b.date),[date,date,next,next,next,next]);
 x.plan.placements.push({match:'other:1-1-1',date,court:'court-1',start:540,pinned:true});
 assert.match(recommendRotationCourtBookings(x).reason,/reconciled/);
 x.plan.placements=[];x.plan.windows=[];assert.equal(recommendRotationCourtBookings(x).status,'search-exhausted');
});
test('12-player 3-court recommendation makes 18 real-court bookings without mutating the run',()=>{
 const x=fixture();x.run=createRotationRun({players:Array.from({length:12},(_,i)=>'p'+i),courts:3,rounds:6},x.run.scoring).run;
 x.roster=x.run.players.map(id=>({id,source:'passport',person:'person-'+id}));x.courtIds.push('court-3');
 x.plan.courts.push({id:'court-3',name:'Court 3'});x.plan.windows.push({date,court:'court-3',start:540,end:1020});
 const before=structuredClone(x),r=recommendRotationCourtBookings(x);
 assert.equal(r.status,'ready');assert.equal(r.bookings.length,18);assert.equal(r.bookings.at(-1).start,690);
 assert.deepEqual(x,before);
});
