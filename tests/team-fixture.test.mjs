import test from "node:test";
import assert from "node:assert/strict";
import { assignCourts, fixtureResult, lineupCandidates, lineupIssues, lockLineups, manshiRules, newFixture, rulesIssue,
  saveScore, startMatch, submitLineup, substitute, suggestLineup, teams, verifyFixture, winningPlayers,
} from "../src/lib/team-events/fixture.ts";

const score=(a,b)=>({kind:"score",a,b});
function submitted(rules=manshiRules()){
  let state=newFixture(rules);
  for(const team of teams){
    const lineup=suggestLineup(state,team);
    assert.ok(lineup,"A sample lineup should fit");
    assert.deepEqual(lineupIssues(state,team,lineup),[]);
    state=submitLineup(state,team,lineup);
    assert.ok(state);
  }
  return state;
}
function scheduled(rules=manshiRules()){
  const state=lockLineups(submitted(rules));
  const plan=assignCourts(state);
  assert.deepEqual(plan.unplaced,[]);
  return {...state,courts:plan.courts};
}

test("lineup choices apply the roster, age and gender constraints to each position",()=>{
  const state=newFixture();
  state.roster.a=state.roster.a.filter(id=>id!==2 && id!==7);
  const [senior,,,anyPair,mixed]=state.rules.slots;
  const ids=(slot,position)=>lineupCandidates(state,"a",slot,position).map(p=>p.id);
  assert.deepEqual(ids(senior,0),[1,3]);
  assert.deepEqual(ids(senior,1),[1,3]);
  assert.deepEqual(ids(mixed,0),[1,3]);
  assert.deepEqual(ids(mixed,1),[8,9]);
  assert.deepEqual(ids(anyPair,0),[1,3,4,5,6,8,9,10,11,12]);
  assert.deepEqual(ids({...senior,minAge:60},0),[]);
});
test("rejects ineligible participants, duplicate pair members, and excessive repeats",()=>{
  const state=newFixture(), good=suggestLineup(state,"a");
  assert.equal(lockLineups(state),undefined);
  assert.equal(submitLineup(state,"b",{...good}),undefined);
  for(const [lineup,issue] of [
    [{...good,m1:[4,2]},/isn’t eligible/],
    [{...good,m4:[1,1]},/two different players/],
    [{...good,m1:[1,2],m2:[1,4],m4:[1,5]},/appearance limit/],
  ]){
    assert.match(lineupIssues(state,"a",lineup).join(" "),issue);
    assert.equal(submitLineup(state,"a",lineup),undefined);
  }
  assert.deepEqual(lineupIssues(state,"a",{...good,m4:[5,6]}),[]);
  assert.equal(rulesIssue({...state.rules,maxAppearances:1,maxRoster:6}),"There aren’t enough roster places for this appearance limit.");
  assert.ok(submitted({...state.rules,maxAppearances:1}));
});
test("locks both lineups, preserves started courts during substitution, and audits a corrected fixture",()=>{
  let state=scheduled();
  const started=state.courts.m1;
  state=startMatch(state,"m1");
  assert.ok(state);
  assert.equal(substitute(state,"a","m1",state.submitted.a,"late change"),undefined);
  const change={...state.submitted.a,m4:[5,6]};
  state=substitute(state,"a","m4",change,"Reserve called in");
  assert.ok(state);
  assert.equal(state.courts.m1.start,started.start);
  assert.equal(state.courts.m1.court,started.court);
  assert.match(state.log.at(-1),/Reserve called in/);
  const overlapping=Object.values(state.courts).filter(s=>s.game!=="m1"&&s.court===started.court);
  assert.ok(overlapping.length);
  assert.equal(startMatch(state,overlapping[0].game),undefined);
  assert.equal(saveScore(state,"m2",score(11,7)),undefined);
  assert.equal(saveScore(state,"m1",score(11,10)),undefined);
  for(const [id,a,b] of [["m1",11,7],["m3",11,7],["m5",11,7],["m2",7,11],["m4",7,11]]){
    if(!state.started.includes(id))state=startMatch(state,id);
    state=saveScore(state,id,score(a,b));
    assert.ok(state);
    if(id==="m5"){
      assert.deepEqual(fixtureResult(state),{wins:{a:3,b:0},played:3,total:5,clinched:"a",complete:false});
      assert.equal(verifyFixture(state),undefined);
    }
  }
  assert.equal(fixtureResult(state).wins.b,2);
  state=verifyFixture(state);
  assert.equal(state.verified,true);
  assert.equal(saveScore(state,"m1",score(7,11)),undefined);
  state=saveScore(state,"m1",score(7,11),"Card checked");
  assert.equal(state.verified,false);
  assert.equal(fixtureResult(state).clinched,"b");
  assert.match(state.log.at(-1),/Card checked/);
  assert.equal(verifyFixture(state).verified,true);
});
test("30 mixed match slots on shared team courts respect the actual players and their rest",()=>{
  const base=manshiRules(), rules={...base,courtCount:6,maxAppearances:0,slots:Array.from({length:30},(_,i)=>({
    ...base.slots[i%5],id:"m"+i,category:i%4===0?"any-singles":base.slots[i%5].category,bestOf:i%3===0?3:1,
  }))};
  const state=scheduled(rules);
  const slots=Object.values(state.courts);
  assert.equal(slots.length,30);
  assert.ok(new Set(slots.map(s=>s.court)).size>1);
  for(const a of slots)for(const b of slots){
    if(a.game===b.game)continue;
    if(a.court===b.court)assert.ok(a.start+a.minutes<=b.start||b.start+b.minutes<=a.start,"Court overlap");
    const sharesPlayer=teams.some(t=>state.submitted[t][a.game].some(p=>state.submitted[t][b.game].includes(p)));
    if(sharesPlayer)assert.ok(a.start+a.minutes+rules.rest<=b.start||b.start+b.minutes+rules.rest<=a.start,"Player rest conflict");
  }
});


test("match winner cards use the played lineup including substitutes, retain available photos and omit walkovers",()=>{
  let state=playedFixtureWithPhoto();
  const edited={...state.submitted.a,m4:[5,6]};
  state=substitute(state,"a","m4",edited,"Reserve arrived");
  assert.ok(state);
  state=startMatch(state,"m4");
  state=saveScore(state,"m4",{kind:"score",a:11,b:5});
  assert.deepEqual(winningPlayers(state,"m4").map(({name,photo})=>[name,photo]),[["Aaron Shen","/player-photos/fixture-test.webp"],["Leo Gao",undefined]]);
  state=saveScore(state,"m4",{kind:"walkover",winner:"a"},"No play");
  assert.deepEqual(winningPlayers(state,"m4"),[]);
});

function playedFixtureWithPhoto(){
  const original=newFixture();
  let state=newFixture(original.rules,{...original.sides,a:{...original.sides.a,players:original.sides.a.players.map(p=>p.id===5?{...p,photo:"/player-photos/fixture-test.webp"}:p)}});
  for(const team of teams)state=submitLineup(state,team,suggestLineup(state,team));
  state=lockLineups(state);
  const plan=assignCourts(state);
  assert.deepEqual(plan.unplaced,[]);
  return {...state,courts:plan.courts};
}
