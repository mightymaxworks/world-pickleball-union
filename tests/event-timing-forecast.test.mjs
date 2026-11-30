import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newDivision} from '../src/lib/events/competition.ts';
import {emptyDraft} from '../src/lib/events/model.ts';
import {extendForecastDays,forecastEvent} from '../src/lib/rehearsal/event-forecast.ts';
import {defaultPlan} from '../src/lib/scheduling/planner.ts';

const date='2027-06-01', second='2027-06-02', third='2027-06-03';
const a='10000000-0000-4000-8000-000000000001', b='10000000-0000-4000-8000-000000000002';
const timing={minutes:20,rest:10};
const division=(id,format,capacity,name)=>({...newDivision('singles',id,[]),format,capacity,name});
const draft=(...divisions)=>({...emptyDraft(),title:'One event',date,divisions});
const oneCourt=(start=540,end=600)=>{
  const plan=defaultPlan(date);
  return {...plan,courts:plan.courts.slice(0,1),windows:[{court:'court-1',date,start,end}]};
};

test('forecast combines different formats and suggests starts and finishes per division and event day',()=>{
  const spec=draft(division(a,'pools',8,'Pool singles'),division(b,'single-elimination',4,'Knockout'));
  const plan=oneCourt(540,720);
  const preview=forecastEvent(spec,plan,timing,{[a]:8,[b]:4},false);
  assert.equal(preview.fit,true);
  assert.equal(preview.matches,18);
  assert.equal(preview.unplaced,0);
  assert.ok(preview.days.length>1);
  assert.equal(preview.addedDays[0],second);
  assert.ok(preview.divisions.every(d=>d.times.length>0));
  for(const d of preview.days){assert.ok(d.start>=540&&d.end<=720);}
  assert.deepEqual(plan.days,[date]);
});
test('one event uses repeat player IDs across confirmed divisions',()=>{
  const pair=['Player A','Player B'].map((label,i)=>({id:i+1,label}));
  const spec=draft(division(a,'single-elimination',2,'First'),division(b,'single-elimination',2,'Second'));
  const plan={...defaultPlan(date),windows:defaultPlan(date).windows.map(w=>({...w,end:600}))};
  const projected=forecastEvent(spec,plan,timing,{[a]:2,[b]:2},false);
  assert.equal(projected.divisions[0].times[0].start,540);
  assert.equal(projected.divisions[1].times[0].start,540);
  const roster={entries:[a,b].flatMap(id=>pair.map((p,i)=>({division:id,id:id+i,players:[p]}))),pending:0};
  const confirmed=forecastEvent(spec,plan,timing,{},false,roster);
  assert.equal(confirmed.confirmedPlayers,2);
  assert.equal(confirmed.divisions[1].times[0].start,570);
  assert.equal(confirmed.days[0].end,590);
});
test('private reservations and date restrictions are respected without deleting existing dates or pins',()=>{
  const spec=draft(division(a,'single-elimination',2,'Open'),division(b,'single-elimination',2,'Junior'));
  const base=extendForecastDays(oneCourt(),3);
  base.rules=[{division:b,size:3,minutes:20,rest:10,days:[second],preferred:second,start:0,end:1440,split:false}];
  base.bookings=[{id:'clinic',name:'Coaching',date,court:'court-1',start:540,minutes:40}];
  base.placements=[{match:'example:3-1-1',date:third,court:'court-1',start:540,pinned:true}];
  const plan=forecastEvent(spec,base,timing,{[a]:2,[b]:2},false);
  assert.equal(plan.divisions[0].times[0].start,580);
  assert.equal(plan.divisions[1].times[0].date,second);
  assert.deepEqual(plan.plan.days,[date,second,third]);
  assert.deepEqual(plan.plan.placements,base.placements);
  assert.deepEqual(plan.plan.bookings,base.bookings);
});
test('an impossible required window and a blocked knockout are not shown as fits',()=>{
  const spec=draft(division(a,'round-robin',4,'Round robin'));
  const plan={...oneCourt(),rules:[{division:a,size:4,minutes:20,rest:10,days:[date],preferred:date,start:0,end:1440,split:false}]};
  const checked=forecastEvent(spec,plan,timing,{[a]:4},false);
  assert.equal(checked.fit,false);
  assert.ok(checked.unplaced>0);
  const blocked=draft(division(a,'pools',4,'Pool of four'));
  assert.throws(()=>forecastEvent(blocked,oneCourt(),timing,{[a]:4},false),/needs a valid draw/);
});
