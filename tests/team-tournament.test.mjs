import test from "node:test";
import assert from "node:assert/strict";
import { fixtureResult, saveScore, verifyFixture } from "../src/lib/team-events/fixture.ts";
import { advanceTournament,currentStage,fixtureLocked,fixtureWinner,knockoutBracket,newTournament,pools,replaceFixture,simulateStage,stageReady,standings } from "../src/lib/team-events/tournament.ts";

test("six distinct teams play two round-robin pools, cross over in semifinals, and produce a verified champion",()=>{
  let event=newTournament();
  assert.equal(new Set(Object.values(pools).flat().flatMap(t=>t.players.map(p=>p.id))).size,72);
  assert.equal(event.fixtures.length,6);
  assert.deepEqual(knockoutBracket(event).map(n=>n.sides.map(s=>s.name)),[
    ["Pool A #1","Pool B #2"],["Pool B #1","Pool A #2"],["Winner of Semifinal 1","Winner of Semifinal 2"]]);
  assert.deepEqual(knockoutBracket(event).at(-1).sides.map(s=>s.from),["S1","S2"]);
  for(const pool of ["A","B"]){
    const fixtures=event.fixtures.filter(f=>f.pool===pool);
    assert.equal(new Set(fixtures.map(f=>[f.state.sides.a.name,f.state.sides.b.name].sort().join())).size,3);
    for(const team of pools[pool])assert.equal(fixtures.filter(f=>Object.values(f.state.sides).includes(team)).length,2);
  }
  assert.equal(advanceTournament(event),event);
  event=simulateStage(event);
  assert.ok(stageReady(event,"pool"));
  assert.deepEqual(standings(event,"A").map(r=>[r.team.name,r.played,r.wins]),[["Manshi",2,2],["Summit",2,1],["River",2,0]]);
  assert.deepEqual(standings(event,"B").map(r=>[r.team.name,r.points]),[["Hive",6],["Metro",3],["Horizon",0]]);
  event=advanceTournament(event);
  assert.equal(currentStage(event),"semi");
  const first=event.fixtures[0];
  assert.ok(fixtureLocked(event,first));
  assert.equal(replaceFixture(event,first.id,{...first.state,verified:false}),event);
  assert.deepEqual(event.fixtures.slice(-2).map(f=>[f.state.sides.a.name,f.state.sides.b.name]),[["Manshi","Metro"],["Hive","Summit"]]);
  assert.equal(advanceTournament(event),event);
  event=simulateStage(event);
  assert.deepEqual(knockoutBracket(event).at(-1).sides.map(s=>s.name),["Manshi","Hive"]);
  event=advanceTournament(event);
  assert.equal(currentStage(event),"final");
  assert.ok(event.fixtures.filter(f=>f.stage==="semi").every(f=>fixtureLocked(event,f)));
  assert.equal(fixtureWinner(event.fixtures.at(-1).state),undefined);
  assert.equal(advanceTournament(event),event);
  event=simulateStage(event);
  assert.ok(stageReady(event,"final"));
  assert.equal(event.fixtures.filter(f=>f.state.verified).length,9);
  assert.equal(fixtureWinner(event.fixtures.at(-1).state).name,"Manshi");
  assert.deepEqual(knockoutBracket(event).at(-1).sides.map(s=>[s.name,s.score,s.won]),[["Manshi",3,true],["Hive",2,false]]);
  assert.deepEqual(fixtureResult(event.fixtures.at(-1).state).wins,{a:3,b:2});
  assert.equal(newTournament().fixtures.every(f=>!f.state.verified),true);
});

test("corrections remove an unverified fixture from standings and can change semifinal seeding",()=>{
  let event=simulateStage(newTournament());
  const first=event.fixtures[0];
  let revised=saveScore(first.state,"m1",{kind:"score",a:7,b:11},"Rehearsal score check");
  event=replaceFixture(event,first.id,revised);
  assert.equal(stageReady(event,"pool"),false);
  assert.equal(advanceTournament(event),event);
  assert.equal(standings(event,"A").find(r=>r.team.name==="Manshi").played,1);
  event=simulateStage(event);
  const replayed=event.fixtures[0].state;
  assert.deepEqual(replayed.scores.m1,revised.scores.m1);
  assert.ok(replayed.verified);
  assert.deepEqual(standings(event,"A").map(r=>[r.team.name,r.wins]),[["Summit",2],["Manshi",1],["River",0]]);
  assert.deepEqual(advanceTournament(event).fixtures.slice(-2).map(f=>[f.state.sides.a.name,f.state.sides.b.name]),[["Summit","Metro"],["Hive","Manshi"]]);
  revised=verifyFixture(revised);
  assert.equal(fixtureWinner(revised).name,"Summit");
});
