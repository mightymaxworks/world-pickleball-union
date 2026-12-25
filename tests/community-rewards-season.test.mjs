import assert from 'node:assert/strict';
import {test} from 'node:test';
import {metazoneTemplate} from '../src/lib/community-rewards/policy.ts';
import {previewSeasonCalendar} from '../src/lib/community-rewards/season.ts';
const setup=()=>({organisation:'org-one',programme:'metazone',season:'2027-h1',timezone:'Asia/Shanghai',
 start:'2027-01-01',end:'2027-06-30',weeklyDay:6,monthlyDay:31,championshipDate:'2027-06-30',policy:metazoneTemplate()});
test('weekly, month-end and championship calendar stays in season and previews collisions',()=>{
 const d=setup(),before=structuredClone(d),r=previewSeasonCalendar(d);
 assert.equal(r.status,'ready');assert.equal(r.applyEligible,false);assert.deepEqual(d,before);
 assert.equal(r.candidates.filter(c=>c.level==='weekly').length,26);
 assert.deepEqual(r.candidates.filter(c=>c.level==='monthly').map(c=>c.date),
  ['2027-01-31','2027-02-28','2027-03-31','2027-04-30','2027-05-31','2027-06-30']);
 assert.deepEqual(r.candidates.filter(c=>c.level==='championship').map(c=>c.date),['2027-06-30']);
 assert.ok(r.sameDayReviews.some(x=>x.date==='2027-06-30'&&x.levels.includes('championship')));
 assert.equal(new Set(r.candidates.map(c=>c.key)).size,r.candidates.length);
 assert.ok(r.candidates.every(c=>c.status==='draft-preview'));
 assert.deepEqual(previewSeasonCalendar(d),r);
});
test('calendar keys are programme, organisation and season scoped; policy is copied',()=>{
 const d=setup(),r=previewSeasonCalendar(d);
 for(const [key,val] of [['programme','other'],['organisation','org-two'],['season','different']]){
  const x=previewSeasonCalendar({...d,[key]:val});assert.notEqual(x.candidates[0].key,r.candidates[0].key);
 }
 d.policy.version=2;d.policy.levels.weekly.win=999;
 assert.equal(r.policy.version,1);assert.equal(r.policy.levels.weekly.win,5);
});
test('civil calendar recurrence across leap dates and DST remains consistent',()=>{
 const d={...setup(),timezone:'America/New_York',start:'2028-02-01',end:'2028-03-31',championshipDate:null};
 const r=previewSeasonCalendar(d);assert.equal(r.status,'ready');
 assert.deepEqual(r.candidates.filter(c=>c.level==='monthly').map(c=>c.date),['2028-02-29','2028-03-31']);
 assert.equal(r.candidates.filter(c=>c.level==='weekly').length,8);
});
test('invalid ranges, dates, settings and empty schedules fail closed',()=>{
 for(const patch of [{start:'2027-02-30'},{end:'2026-12-31'},{end:'2028-01-02'},{timezone:'Not/Real'},
  {weeklyDay:7},{monthlyDay:0},{championshipDate:'2027-07-01'},
  {weeklyDay:null,monthlyDay:null,championshipDate:null},{organisation:'not valid'}]){
  assert.equal(previewSeasonCalendar({...setup(),...patch}).status,'invalid');
 }
});
