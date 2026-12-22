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

test("all organiser guide states have equivalent actions and readable Mandarin copy",()=>{
  const base={published:true,confirmed:3};
  const empty={locked:false,total:0,missingCourts:0,missingScores:0,rehearsal:"unavailable",live:false,published:false,correction:false,signed:false};
  const scheduled={...empty,locked:true,total:3,missingScores:3,rehearsal:"pending"};
  const scored={...scheduled,live:true,missingScores:0};
  const cases=[
    {published:false,confirmed:0},
    {published:false,confirmed:0,issue:"Set a future entry deadline."},
    base,
    ...["new","incomplete","saved","blocked","ready","open","paused","unavailable","closed"].map(registration=>({...base,registration})),
    ...[empty,{...empty,locked:true},{...scheduled,rehearsal:"unavailable"},scheduled,{...scheduled,rehearsal:"complete"},{...scheduled,live:true},
      {...scored,awaitingKnockout:true},{...scored,correction:true},scored,{...scored,published:true,anotherDivisionBlocked:true},{...scored,published:true},{...scored,published:true,signed:true}]
      .map(progress=>({...base,registration:"closed",progress})),
  ];
  for(const input of cases){
    const en=pilotGuide(input),zh=pilotGuide(input,"zh-Hans");
    assert.deepEqual([zh.step,zh.action],[en.step,en.action],JSON.stringify(input));
    assert.match(zh.title,/\p{Script=Han}/u);
    assert.match(zh.detail,/\p{Script=Han}/u);
    if(en.label)assert.match(zh.label,/\p{Script=Han}/u);
    else assert.equal(zh.label,undefined);
  }
});
test("deadline, confirmed count, scores and unknown validation details survive locale switching",()=>{
  const open=pilotGuide({published:true,registration:"open",confirmed:12,deadline:"2027-01-05 15:00 (Asia/Shanghai)"},"zh-Hans");
  assert.match(open.detail,/15:00 \(Asia\/Shanghai\)/);
  assert.match(open.detail,/12 名球员/);
  const score=pilotGuide({published:true,registration:"closed",confirmed:12,progress:{locked:true,total:18,missingCourts:0,missingScores:7,rehearsal:"complete",live:true,published:false,correction:false,signed:false}},"zh-Hans");
  assert.match(score.detail,/18 场比赛中，还有 7 场/);
  const raw="Fictional division alpha: custom validation rule";
  assert.equal(pilotGuide({published:false,confirmed:0,issue:raw},"zh-Hans").detail,raw);
  assert.equal(pilotGuide({published:true,confirmed:0,registration:"incomplete",registrationDetail:"Add a valid public contact email."},"zh-Hans").detail,"请添加有效的公开联系邮箱。");
});
