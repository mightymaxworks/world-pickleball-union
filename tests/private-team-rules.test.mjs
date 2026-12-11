import assert from "node:assert/strict";
import test from "node:test";
import {clubRules, fixtureResult, lineupIssues, manshiRules, newFixture, parseTeamRules, practicePlayers, recordDecider, suggestLineup, verifyFixture} from "../src/lib/team-events/fixture.ts";
import {createPrivateRun, privateView, runCommand} from "../src/lib/team-events/private-run.ts";

test("Manshi remains the default, and invalid configurations are rejected",()=>{
  assert.deepEqual(createPrivateRun("2027-01-02").rules,manshiRules());
  assert.equal(parseTeamRules({...clubRules(),courtCount:13}),undefined);
  assert.equal(parseTeamRules({...clubRules(),slots:[{category:"unknown"}]}),undefined);
  assert.equal(parseTeamRules({...clubRules(),maxAppearances:1,maxRoster:3}),undefined);
  const config=clubRules();
  const sample=structuredClone(config);
  sample.slots[0].id="untrusted";
  assert.deepEqual(parseTeamRules(sample),config);
});

for(const [format,stages,count] of [
  ["pools-knockout",["pool","semi","final"],9],
  ["round-robin",["pool"],15],
  ["single-elimination",["opening","semi","final"],5],
])test("six saved rosters to a verified winner in "+format,()=>{
  const org={organiser:true,person:"director"};
  let state=createPrivateRun("2027-01-02");
  assert.throws(()=>runCommand(state,{organiser:false,person:"not-the-director"},{action:"configure",rules:clubRules()}),/organiser/);
  assert.throws(()=>runCommand(state,org,{action:"configure",rules:clubRules(),format:"unsupported"}),/format/);
  state=runCommand(state,org,{action:"configure",rules:clubRules(),format});
  const apply=(action,fields={},actor=org)=>{state=runCommand(state,actor,{action,...fields});};
  assert.throws(()=>apply("check-in",{team:"Manshi"}),/captain/);
  const captains={};
  for(const [n,{name}] of state.registration.entries()){
    state=runCommand(state,org,{action:"invite",team:name},"invite-"+n);
    for(let i=0;i<3;i++){
      const actor={organiser:false,person:"team-"+n+"-player-"+i,passport:{name:name+" Player "+i,birthDate:"1985-02-01",gender:"men"}};
      state=runCommand(state,actor,{action:"join",team:name},"invite-"+n);
      if(i===0)captains[name]=actor;
    }
    const captain=state.registration.find(t=>t.name===name).members[0];
    apply("captain",{team:name,player:captain.id});
    apply("check-in",{team:name});
  }
  const before=privateView(state,org);
  assert.equal(before.rules.slots[0].category,"any-singles");
  apply("lock-registration");
  assert.throws(()=>apply("configure",{rules:manshiRules()}),/locked/);
  assert.equal(privateView(state,org).format,format);
  if(format==="single-elimination"){
    const preview=privateView(state,org).bracket;
    assert.equal(preview[2].sides[0].source,"Seed 1 · Bye");
    assert.equal(preview[3].sides[0].source,"Seed 2 · Bye");
    assert.deepEqual(preview[2].sides[1].from,"Q1");
  }
  for(const stage of stages){
    const ids=state.tournament.fixtures.filter(f=>f.stage===stage).map(f=>f.id);
    for(const fixture of ids){
      const match=state.tournament.fixtures.find(f=>f.id===fixture);
      assert.deepEqual(match.state.rules,clubRules());
      for(const side of ["a","b"]){
        const lineup=suggestLineup(match.state,side);
        assert.ok(lineup);
        assert.equal(lineup.m1.length,1);
        assert.equal(lineup.m2.length,2);
        apply("submit-lineup",{fixture,lineup},captains[match.state.sides[side].name]);
      }
      apply("lock-lineups",{fixture});
      apply("schedule",{fixture});
      for(const line of match.state.rules.slots){
        apply("start",{fixture,match:line.id});
        apply("score",{fixture,match:line.id,outcome:{kind:"score",a:11,b:5}});
      }
      apply("verify",{fixture});
    }
    if(stage!==stages.at(-1))apply("advance");
  }
  const finished=privateView(state,org);
  assert.equal(finished.champion,"Manshi");
  assert.equal(finished.fixtures.length,count);
  if(format==="round-robin"){
    assert.equal(new Set(finished.fixtures.map(f=>f.teams.toSorted().join("|"))).size,15);
    assert.equal(finished.standings.A.length,6);
    assert.deepEqual(finished.standings.A.map(t=>t.played),[5,5,5,5,5,5]);
    assert.deepEqual(finished.bracket,[]);
    assert.throws(()=>apply("advance"),/advancing/);
  }
});

test("a level even-line tie requires its own deciding score",()=>{
  const base=clubRules();
  const rules={...base,slots:[...base.slots,{id:"m4",category:"any-singles",minAge:0,bestOf:1}]};
  let state={...newFixture(rules),scores:{
    m1:{kind:"score",a:11,b:5},m2:{kind:"score",a:11,b:5},m3:{kind:"score",a:5,b:11},m4:{kind:"score",a:5,b:11}
  }};
  assert.equal(verifyFixture(state),undefined);
  state=recordDecider(state,{kind:"score",a:5,b:11});
  assert.equal(fixtureResult(state).clinched,"b");
  assert.ok(verifyFixture(state).verified);
});

test("30 lines with no repeat players use legal lineups at supported roster sizes",()=>{
  const players=Array.from({length:30},(_,i)=>({...practicePlayers.a[i%12],id:i+1}));
  const rules=parseTeamRules({...clubRules(),minRoster:30,maxRoster:60,maxAppearances:1,
    slots:Array.from({length:30},()=>({category:"any-singles",minAge:0,bestOf:1}))});
  const state=newFixture(rules,{a:{name:"Team A",players},b:{name:"Team B",players}});
  const lineup=suggestLineup(state,"a");
  assert.ok(lineup);
  assert.deepEqual(lineupIssues(state,"a",lineup),[]);
  assert.equal(new Set(Object.values(lineup).flat()).size,30);
});
