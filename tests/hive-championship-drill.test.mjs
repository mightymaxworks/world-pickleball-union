import assert from "node:assert/strict";
import test from "node:test";
import {beginChampionship,championshipCSV,commandChampionship} from "../src/lib/rehearsal/championship-drill.ts";
import {gameLines} from "../src/lib/rehearsal/draw.ts";
import {projection} from "../src/lib/rehearsal/session.ts";
import {scanConflicts,timingIssue} from "../src/lib/rehearsal/schedule.ts";

function play(mode){
  let state=beginChampionship(mode);
  const states=new Map();
  while(state.step!=="complete"){
    assert.ok(!states.has(state.step));
    states.set(state.step,state);
    const result=commandChampionship(state,{type:state.step});
    assert.ok("value" in result,state.step+": "+result.error);
    state=result.value;
  }
  return {state,states};
}
function validSchedule(lab){
  assert.deepEqual(lab.schedule.unplaced,[]);
  assert.deepEqual(scanConflicts(lab.draw,lab.schedule,projection(lab),lab.settings.rest),[]);
  for(const slot of lab.schedule.slots.values())
    assert.equal(timingIssue(slot,lab.settings,lab.fixture.days.length,undefined,lab.draw.byId.get(slot.game).division),null);
}

test("clean championship checks in 120 unique people, plays two days and publishes exactly one edition",()=>{
  const {state,states}=play("clean");
  const lab=state.lab;
  assert.equal(new Set(lab.draw.divisions.flatMap(d=>d.entries.flatMap(e=>e.players))).size,120);
  assert.equal(lab.draw.divisions.length,5);
  assert.equal(lab.fixture.courts.length,7);
  assert.equal(new Set([...lab.schedule.slots.values()].map(s=>s.day)).size,2);
  assert.equal(lab.draw.divisions.find(d=>d.id==="teams").entries.length,6);
  assert.equal(lab.draw.games.filter(g=>g.team).length,9);
  assert.ok(lab.draw.games.filter(g=>g.team).every(g=>gameLines(g)===5));
  assert.equal(lab.schedule.slots.size,lab.draw.games.reduce((sum,g)=>sum+gameLines(g),0));
  assert.equal(states.get("partner").pending,true);
  assert.equal(states.get("captain").pending,false);
  assert.equal(state.published.number,1);
  assert.equal(state.published.winners.length,5);
  assert.equal(state.published.awards.length,48);
  validSchedule(lab);
});

test("disrupted championship preserves locked play, checks eligibility and concurrency, and republishes without double counting",()=>{
  const {state,states}=play("disrupted");
  assert.equal(state.promoted,true);
  assert.equal(states.get("checkIn").log.at(-1),"Ineligible men’s 35+ lineup refused. Eligible replacement accepted.");
  assert.ok(state.lab.draw.entries.get("singles-entry-40").players.includes(121));
  const draft=states.get("applyDelay"),after=states.get("poolScores");
  assert.strictEqual(draft.lab,states.get("prepareDelay").lab);
  assert.ok(draft.delay.moves.length>0);
  const old=draft.lab.schedule.slots.get(draft.incident.slot.id),held=after.lab.schedule.slots.get(old.id);
  assert.equal(held.start,old.start);
  assert.equal(held.court,old.court);
  assert.equal(held.minutes,old.minutes+15);
  assert.ok(![...after.lab.schedule.slots.values()].some(s=>s.day===old.day&&s.court===5&&s.start+s.minutes>old.start));
  assert.match(draft.delay.restCheck,/could not start/);
  assert.ok(draft.delay.player.move.label.startsWith("Open doubles")||draft.delay.player.move.label.startsWith("Club teams"));
  validSchedule(after.lab);
  validSchedule(state.lab);
  assert.notDeepEqual(states.get("lockDraw").qualifiers.before,states.get("lockDraw").qualifiers.after);
  assert.strictEqual(states.get("scoreConflict").lab,states.get("blockCorrection").lab);
  assert.ok(state.scoring.staleWasBlocked&&state.scoring.retryWasIgnored);
  const initial=states.get("correct").published, pending=states.get("republish").published;
  assert.strictEqual(initial,pending);
  assert.equal(state.published.number,2);
  assert.notDeepEqual(initial.winners.find(w=>w.division==="Mixed doubles"),state.published.winners.find(w=>w.division==="Mixed doubles"));
  assert.equal(new Set(state.published.awards.map(row=>row.player)).size,state.published.awards.length);
  assert.equal(initial.awards.reduce((n,row)=>n+row.points,0),state.published.awards.reduce((n,row)=>n+row.points,0));
  assert.match(championshipCSV(state.published),/"2","Mixed doubles"/);
  assert.doesNotMatch(championshipCSV(state.published),/^"1",/m);
  assert.equal(commandChampionship(states.get("publish"),{type:"finish"}).error,"Finish the current task first.");
});
