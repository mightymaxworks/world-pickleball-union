import assert from "node:assert/strict";
import {test} from "node:test";
import {createRotationRun,changeRotationRun,rotationRunStandings,rotationRunIssue} from "../src/lib/tournaments/rotation-run.ts";
const scoring={bestOf:1,settings:{mode:"rally",target:11,margin:2}};
const input={players:Array.from({length:12},(_,i)=>"p"+i),courts:3,rounds:6,seed:42};
const create=()=>{const result=createRotationRun(input,scoring);assert.equal(result.status,"ready",result.reason);return result.run;};
test("rotation creates immutable match IDs and stable revisioned scores; first score locks the match",()=>{
 const run=create();assert.equal(run.revision,1);assert.equal(rotationRunIssue(run),null);
 assert.equal(new Set(run.rounds.flatMap(r=>r.matches.map(m=>m.id))).size,18);
 const first=run.rounds[0].matches[0],score={kind:"score",a:11,b:7};
 const scored=changeRotationRun(run,1,{action:"score",fixture:first.id,outcome:score});
 assert.equal(scored.status,"ready");assert.equal(scored.run.revision,2);assert.equal(scored.run.rounds[0].matches[0].status,"complete");
 assert.equal(run.rounds[0].matches[0].status,"planned","original state is immutable");
 assert.equal(changeRotationRun(scored.run,1,{action:"start",fixture:"R1-M2"}).status,"conflict");
 assert.equal(changeRotationRun(scored.run,2,{action:"score",fixture:first.id,outcome:score}).status,"invalid");
 const board=rotationRunStandings(scored.run);assert.equal(board.scoredMatches,1);
 for(const p of first.sideA)assert.equal(board.standings.find(r=>r.player===p).wins,1);
});
test("score correction is explicit, audited and recalculates individual standings",()=>{
 const run=create(),first=run.rounds[0].matches[0];
 const scored=changeRotationRun(run,1,{action:"score",fixture:first.id,outcome:{kind:"score",a:11,b:7}});
 assert.equal(changeRotationRun(scored.run,2,{action:"correct",fixture:first.id,outcome:{kind:"score",a:7,b:11},reason:""}).status,"invalid");
 const correction=changeRotationRun(scored.run,2,{action:"correct",fixture:first.id,outcome:{kind:"score",a:7,b:11},reason:"Score entered backwards"});
 assert.equal(correction.status,"ready");assert.deepEqual(correction.audit,{action:"correct",fixture:first.id,previous:[[11,7]],games:[[7,11]],reason:"Score entered backwards"});
 for(const p of first.sideB)assert.equal(rotationRunStandings(correction.run).standings.find(r=>r.player===p).wins,1);
});
test("future court reassignment preserves ID, repeated partnership is rejected, started round cannot change",()=>{
 const run=create(),r=run.rounds[1];
 const changed=r.matches.map((m,i)=>({...m,court:r.matches[(i+1)%3].court}));
 const moved=changeRotationRun(run,1,{action:"replace-round",round:r.number,matches:changed,resting:r.resting});
 assert.equal(moved.status,"ready");assert.deepEqual(moved.run.rounds[1].matches.map(m=>m.id),r.matches.map(m=>m.id));
 const repeated=changeRotationRun(run,1,{action:"replace-round",round:r.number,matches:run.rounds[0].matches,resting:r.resting});
 assert.equal(repeated.status,"invalid");assert.match(repeated.reason,/partnership/);
 const started=changeRotationRun(run,1,{action:"start",fixture:r.matches[0].id});assert.equal(started.status,"ready");
 assert.equal(changeRotationRun(started.run,2,{action:"replace-round",round:r.number,matches:changed,resting:r.resting}).status,"invalid");
});
test("uses the existing WPU scoring parser; incomplete scores and walkovers rejected",()=>{
 const run=create(),fixture=run.rounds[0].matches[0].id;
 for(const outcome of [{kind:"score",a:10,b:7},{kind:"score",a:11,b:10},{kind:"walkover",winner:"a"}])assert.equal(changeRotationRun(run,1,{action:"score",fixture,outcome}).status,"invalid");
 const bestOf=createRotationRun(input,{...scoring,bestOf:3});assert.equal(bestOf.status,"ready");
 assert.equal(changeRotationRun(bestOf.run,1,{action:"score",fixture,outcome:{kind:"series",games:[[11,7]]}}).status,"invalid");
 assert.equal(changeRotationRun(bestOf.run,1,{action:"score",fixture,outcome:{kind:"series",games:[[11,7],[8,11],[11,4]]}}).status,"ready");
});
