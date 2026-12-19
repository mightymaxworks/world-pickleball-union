import assert from "node:assert/strict";
import test from "node:test";
import {clubRules,suggestLineup,fixtureResult} from "../src/lib/team-events/fixture.ts";
import {advanceTournament,canSwapTeamOpening,swapTeamOpening,teamOpeningPositions,currentStage,knockoutBracket,newSeededTournament,practiceSeedOrder,simulateStage,standings,teamFixtureCount,teamGroupCounts,teamGroupScoresLocked,nextTeamRound,tournamentWinner} from "../src/lib/team-events/tournament.ts";
import {createPrivateRun,deserializePrivateRun,privateView,readTeamField,runCommand,serializePrivateRun} from "../src/lib/team-events/private-run.ts";
import {buildTeamResult,teamResultCsv} from "../src/lib/team-events/publication.ts";
import {groupScoresLocked,livePoolCounts,poolMatches,reviseLiveGroups,startLivePools} from "../src/lib/tournaments/live-pools.ts";
import {teamVenueAvailability} from "../src/lib/team-events/venue-availability.ts";
import {teamBookings,divisionBookings,officialBookingIssue,officialRoleOverlap,changedBookings,sharedCourtIssue,bookingParticipantOverlap,startRecoveryIssue,moveRecoveryIssue} from "../src/lib/scheduling/shared-courts.ts";
import {externalBookingPlayerKeys} from "../src/lib/scheduling/participant-overlap.ts";
import {teamPodium} from "../src/lib/tournaments/result-podium.ts";

const rules=clubRules();
const namesFor=n=>Array.from({length:n},(_,i)=>"Team "+(i+1));
const make=(n,format)=>newSeededTournament(practiceSeedOrder(namesFor(n),rules),rules,format);
const finish=t=>{
  for(let rounds=0;rounds<5;rounds++){
    t=simulateStage(t);
    if(tournamentWinner(t))return t;
    const next=advanceTournament(t);
    assert.notEqual(next,t);
    t=next;
  }
  assert.fail("Competition never finished.");
};

test("editing groups keeps the IDs and courts for surviving matches and protects matches already in play",()=>{
  const pools=startLivePools(8,"group-edit",2,2),matches=poolMatches(pools.groups);
  const active=matches[0];
  active.startedAt="2027-02-01T10:00:00Z";active.court="Court 1";
  const state={matches,pools,pairs:namesFor(8).map(label=>({label})),checkedIn:[]};
  const remaining=[0,1,2,3,4,5,6,7].filter(n=>n!==active.a&&n!==active.b);
  const groups=[[active.a,active.b],remaining.slice(0,2),remaining.slice(2,4),remaining.slice(4)];
  const revised=reviseLiveGroups(state,groups,"group-edit",2,false);
  assert.equal(groupScoresLocked(state),false);
  assert.equal(revised.matches.find(match=>match.id===active.id).court,"Court 1");
  assert.equal(new Set(revised.matches.map(match=>match.id)).size,revised.matches.length);
  assert.equal(reviseLiveGroups(state,[[active.a,...remaining.slice(0,3)],[active.b,...remaining.slice(3)]],"group-edit",2,false),null);
  active.rally={revision:4,events:[{value:{type:"game",serve:"a",a:0,b:0}},{value:{type:"rally",winner:"a"}},{value:{type:"undo"}}]};
  assert.equal(groupScoresLocked(state),true,"Undo does not reopen groups after the first saved point.");
});

test("the team editor can rebalance a generated draw and stops at the first recorded score",()=>{
  const org={organiser:true,person:"org"},names=namesFor(8);
  const t=make(8,"pools-knockout");
  const field=t.seedOrder;
  const run={...createPrivateRun("2027-02-01",rules,"pools-knockout",names),tournament:t};
  for(const row of run.registration)row.members=field.find(team=>team.name===row.name).players.map(player=>({...player,person:String(player.id)}));
  const groups=names.map((name,i)=>i%2===0?[name,names[i+1]]:null).filter(Boolean);
  const cmd={action:"edit-groups",revision:3,basis:3,groups};
  const updated=runCommand(run,org,cmd);
  assert.equal(updated.poolCount,4);
  assert.equal(updated.tournament.fixtures.length,4);
  assert.equal(teamGroupScoresLocked(updated.tournament),false);
  const poolScoring={mode:"league",win:4,loss:1,countback:"head-to-head"};
  const scored=runCommand(updated,org,{...cmd,revision:4,basis:4,poolScoring});
  assert.deepEqual(scored.tournament.scoring,poolScoring);
  assert.deepEqual(scored.tournament.fixtures,updated.tournament.fixtures);
  const first=scored.tournament.fixtures[0].state;
  first.scores[first.rules.slots[0].id]={kind:"score",a:11,b:8};
  assert.throws(()=>runCommand(scored,org,cmd),/first score/);
});

test("all fields of 2 to 16 teams finish elimination with high seed byes, complete feeder paths, and no phantom matches",()=>{
  for(let n=2;n<=16;n++){
    const t=make(n,"single-elimination"),bracket=knockoutBracket(t);
    const opening=t.fixtures.flatMap(f=>[f.state.sides.a.name,f.state.sides.b.name]);
    const byes=2**Math.ceil(Math.log2(n))-n;
    assert.deepEqual(namesFor(n).filter(name=>!opening.includes(name)),namesFor(byes));
    assert.equal(bracket.length,n-1);
    for(const node of bracket)for(const side of node.sides)if(side.from)assert.ok(bracket.some(n=>n.id===side.from));
    assert.equal(currentStage(finish(t)),"final");
    assert.equal(finish(t).fixtures.length,n-1);
  }
  const semifinal=knockoutBracket(make(8,"single-elimination")).filter(x=>x.round==="Semifinals");
  const nodes=new Map(knockoutBracket(make(8,"single-elimination")).map(x=>[x.id,x]));
  const path=m=>m.sides.flatMap(s=>s.from?path(nodes.get(s.from)):[s.name]);
  assert.deepEqual(path(semifinal[0]).filter(x=>["Team 1","Team 2","Team 3","Team 4"].includes(x)),["Team 1","Team 4"]);
  assert.deepEqual(path(semifinal[1]).filter(x=>["Team 1","Team 2","Team 3","Team 4"].includes(x)),["Team 2","Team 3"]);
});

test("odd and even round robin fields schedule each pair once, with at most one tie per team per round",()=>{
  for(let n=2;n<=16;n++){
    const t=make(n,"round-robin"),occupied=new Set();
    assert.equal(new Set(t.fixtures.map(f=>[f.state.sides.a.name,f.state.sides.b.name].sort().join("|"))).size,teamFixtureCount("round-robin",n));
    for(const f of t.fixtures)for(const side of Object.values(f.state.sides)){
      const key=f.label+" "+side.name;
      assert.ok(!occupied.has(key));occupied.add(key);
    }
    assert.ok(standings(finish(t),"A").every(row=>row.played===n-1));
  }
});

test("pools distribute seeds into two balanced pools, cross over and preserve seed numbers after storage",()=>{
  for(let n=4;n<=16;n++){
    const t=make(n,"pools-knockout"), loaded=JSON.parse(JSON.stringify(t));
    assert.ok(Math.abs(t.groups.A.length-t.groups.B.length)<=1);
    assert.equal(t.groups.A[0].name,"Team 1");
    assert.equal(t.groups.B[0].name,"Team 2");
    assert.equal(standings(loaded,"B")[0].seed,2);
    const completed=simulateStage(loaded);
    const semifinals=advanceTournament(completed).fixtures.filter(f=>f.stage==="semi");
    assert.deepEqual([semifinals[0].state.sides.a.name,semifinals[0].state.sides.b.name],
      [standings(completed,"A")[0].team.name,standings(completed,"B")[1].team.name]);
    assert.equal(finish(t).fixtures.length,teamFixtureCount("pools-knockout",n));
  }
});

test("13 entrants can use four balanced pools while existing automatic draws still use three",()=>{
  assert.deepEqual(livePoolCounts(13),[2,3,4,5,6]);
  assert.equal(startLivePools(13,"pools",2).groups.length,3);
  const groups=startLivePools(13,"pools",2,4).groups;
  assert.deepEqual(groups.map(g=>g.length).sort(),[3,3,3,4]);
  assert.deepEqual(groups.flat().sort((a,b)=>a-b),Array.from({length:13},(_,i)=>i));
});

test("13 teams persist four pools, feed eight qualifiers into quarterfinals and publish all four standings",()=>{
  const org={organiser:true,person:"org"},names=namesFor(13);
  let run=createPrivateRun("2027-02-01",rules,"pools-knockout",names);
  assert.throws(()=>createPrivateRun(run.eventDate,rules,"pools-knockout",namesFor(7),4),/eight teams/);
  run=runCommand(run,org,{action:"configure",rules,teamNames:names,poolCount:4});
  assert.equal(privateView(deserializePrivateRun(serializePrivateRun(run)),org).poolCount,4);
  const tournament=newSeededTournament(practiceSeedOrder(names,rules),rules,"pools-knockout",run.poolCount);
  assert.deepEqual(Object.values(tournament.groups).map(group=>group.length).sort(),[3,3,3,4]);
  assert.equal(tournament.fixtures.length,15);
  assert.equal(advanceTournament(tournament),tournament);
  const finishedPools=simulateStage(tournament);
  const quarter=advanceTournament(finishedPools);
  assert.equal(currentStage(quarter),"quarter");
  const ties=quarter.fixtures.filter(f=>f.stage==="quarter");
  assert.equal(ties.length,4);
  const expected=Object.keys(tournament.groups).flatMap(pool=>standings(finishedPools,pool).slice(0,2).map(x=>x.team.name));
  assert.deepEqual(ties.flatMap(f=>[f.state.sides.a.name,f.state.sides.b.name]).sort(),expected.sort());
  assert.throws(()=>runCommand({...run,tournament},org,{action:"configure",rules,poolCount:2}),/locked/);
  const finished=finish(deserializePrivateRun(serializePrivateRun({...run,tournament})).tournament);
  assert.equal(finished.fixtures.length,22);
  const published=buildTeamResult({...run,tournament:finished},{revision:1,replaces:null,name:"Team test",division:"test",timezone:"UTC"});
  assert.ok(published);
  assert.deepEqual(published.standings.map(group=>group.pool),["A","B","C","D"]);
});

test("13 teams can publish four independent round-robin tables without a knockout or overall champion",()=>{
  const names=namesFor(13),run=createPrivateRun("2027-02-01",rules,"round-robin",names,4);
  const t=newSeededTournament(practiceSeedOrder(names,rules),rules,"round-robin",run.poolCount);
  assert.equal(t.fixtures.length,15);
  const played=simulateStage(t);
  assert.equal(advanceTournament(played),played);
  const published=buildTeamResult({...run,tournament:played},{revision:1,replaces:null,name:"Team pools",division:"test",timezone:"UTC"});
  assert.equal(published.champion,undefined);
  assert.deepEqual(published.standings.map(group=>group.rows.length).sort(),[3,3,3,4]);
});

test("manual seeding protects real rosters and invites and freezes the teams after lock",()=>{
  const org={organiser:true,person:"org"};
  let state=createPrivateRun("2027-02-01",rules,"single-elimination",namesFor(5));
  const act=(action,fields={},actor=org,token)=>{state=runCommand(state,actor,{action,...fields},token);};
  assert.throws(()=>readTeamField(["Ａ","a"],"round-robin"),/different name/);
  assert.throws(()=>readTeamField(["A","B","C"],"pools-knockout"),/4 to 32/);
  assert.throws(()=>readTeamField(namesFor(17),"round-robin"),/2 to 16/);
  for(const name of namesFor(5)){
    act("invite",{team:name},org,"invite "+name);
    for(let i=0;i<3;i++){
      const person=name+" Player "+i;
      act("join",{team:name},{organiser:false,person,passport:{name:person,birthDate:"1987-01-01",gender:"men"}},"invite "+name);
    }
    act("captain",{team:name,player:state.registration.find(r=>r.name===name).members[0].id});
    act("check-in",{team:name});
  }
  assert.throws(()=>act("configure",{rules,teamNames:["Renamed",...namesFor(5).slice(1)]}),/registered players/);
  const order=["Team 5","Team 1","Team 3","Team 4","Team 2"];
  act("configure",{rules,teamNames:order});
  assert.deepEqual(privateView(state,org).teams.map(r=>[r.name,r.seed,r.registered]),order.map((name,i)=>[name,i+1,3]));
  act("lock-registration");
  assert.throws(()=>act("configure",{rules,teamNames:namesFor(5)}),/locked/);
  assert.deepEqual(privateView(state,org).fixtures[0].teams,["Team 4","Team 2"]);
  assert.ok(suggestLineup(state.tournament.fixtures[0].state,"a"));
});


test("a large team snapshot reopens with full fixture rosters without duplicating them into every tie",()=>{
  const names=namesFor(16);
  const config={...rules, minRoster:60,maxRoster:60};
  const seeds=practiceSeedOrder(names,config);
  const run={...createPrivateRun("2027-02-01",config,"round-robin",names),tournament:newSeededTournament(seeds,config,"round-robin")};
  const packed=serializePrivateRun(run);
  assert.ok(Buffer.byteLength(packed)<Buffer.byteLength(JSON.stringify(run))/4);
  const restored=deserializePrivateRun(packed);
  assert.deepEqual(restored,run);
  assert.ok(suggestLineup(restored.tournament.fixtures[119].state,"b"));
});

test("team opening swaps keep pool winners separate and close once a tie has started",()=>{
  const teams=namesFor(13);
  const opening=newSeededTournament(practiceSeedOrder(teams,rules),rules,"pools-knockout",4);
  const positions=teamOpeningPositions(opening);
  assert.equal(positions.length,8);
  const earlier=positions[0];
  const other=positions.find(position=>position.qualifier.place===1&&position.id!==earlier.id&&
    swapTeamOpening(opening,earlier.id,position.id));
  assert.ok(other);
  const changed=runCommand({...createPrivateRun("2027-02-01",rules,"pools-knockout",teams),tournament:opening},
    {organiser:true,person:"org"},{action:"swap-opening-qualifiers",first:earlier.id,second:other.id,confirmed:true});
  assert.deepEqual(teamOpeningPositions(changed.tournament).find(p=>p.id===earlier.id).qualifier,other.qualifier);
  const ready=advanceTournament(simulateStage(changed.tournament));
  assert.equal(ready.fixtures.filter(f=>f.stage==="quarter").length,4);
  ready.fixtures.find(f=>f.stage==="quarter").state.started.push("match");
  assert.equal(canSwapTeamOpening(ready),false);
});

test("optional team bronze playoff uses verified semifinal losers across byes and pool formats",()=>{
  for(const [n,format,count] of [[4,"single-elimination",2],[5,"single-elimination",2],[7,"single-elimination",2],[16,"single-elimination",2],[6,"pools-knockout",2],[13,"pools-knockout",4]]){
    const names=namesFor(n),teams=practiceSeedOrder(names,rules);
    let t=newSeededTournament(teams,rules,format,count,undefined,true);
    assert.equal(t.thirdPlace,true);
    assert.deepEqual(knockoutBracket(t).find(n=>n.id==="BRONZE").sides.map(s=>s.name),["Loser of Semifinal 1","Loser of Semifinal 2"]);
    while(currentStage(t)!=="semi"){
      assert.ok(!t.fixtures.some(f=>f.id==="BRONZE"));
      const scored=simulateStage(t),next=advanceTournament(scored);
      assert.notEqual(next,scored);t=next;
    }
    assert.equal(advanceTournament(t),t);
    t=simulateStage(t);
    const semis=t.fixtures.filter(f=>f.stage==="semi");
    const losers=semis.map(f=>f.state.sides[fixtureResult(f.state).clinched==="a"?"b":"a"].name);
    const finalists=semis.map(f=>f.state.sides[fixtureResult(f.state).clinched].name);
    t=advanceTournament(t);
    const bronze=t.fixtures.find(f=>f.id==="BRONZE");
    assert.equal(bronze.placement,"third-place");
    assert.deepEqual(Object.values(bronze.state.sides).map(s=>s.name),losers);
    assert.deepEqual(Object.values(t.fixtures.find(f=>f.id==="F1").state.sides).map(s=>s.name),finalists);
    assert.equal(t.fixtures.length,teamFixtureCount(format,n,count,true));
    const completed=simulateStage(t);
    const partial={...completed,fixtures:completed.fixtures.map(f=>f.id==="BRONZE"?bronze:f)};
    const org={organiser:true,person:"org"};
    const run=createPrivateRun("2027-02-01",rules,format,names,format==="single-elimination"?undefined:count,undefined,true);
    const meta={revision:1,replaces:null,division:"qa",name:"Synthetic medal test",timezone:"UTC"};
    assert.equal(tournamentWinner(partial),undefined);
    assert.equal(buildTeamResult({...run,tournament:partial},meta),null);
    const reopened=deserializePrivateRun(serializePrivateRun({...run,tournament:completed}));
    const edition=buildTeamResult(reopened,meta);
    assert.ok(edition);
    const places=teamPodium(edition);
    assert.deepEqual(places.map(x=>x.place),[1,2,3,4]);
    assert.equal(new Set(places.map(x=>x.name)).size,4);
    assert.deepEqual(places.slice(2).map(x=>x.name),losers);
    assert.match(teamResultCsv(edition),/"BRONZE","third-place"/);
    assert.equal(privateView(reopened,org).fixtures.find(f=>f.id==="BRONZE").winner,places[2].name);
  }
});
test("team bronze is opt-in, persists after setup edits and cannot be enabled for invalid or locked draws",()=>{
  const org={organiser:true,person:"org"},names=namesFor(5);
  const old=createPrivateRun("2027-02-01",rules,"single-elimination",names);
  assert.equal(privateView(old,org).thirdPlace,false);
  assert.throws(()=>createPrivateRun(old.eventDate,rules,"round-robin",names,undefined,undefined,true),/third.place/i);
  assert.throws(()=>createPrivateRun(old.eventDate,rules,"single-elimination",namesFor(3),undefined,undefined,true),/third.place/i);
  let run=runCommand(old,org,{action:"configure",rules,thirdPlace:true});
  run=runCommand(run,org,{action:"configure",rules,teamNames:[...names].reverse()});
  assert.equal(privateView(deserializePrivateRun(serializePrivateRun(run)),org).thirdPlace,true);
  const t=newSeededTournament(practiceSeedOrder(names,rules),rules,"single-elimination",2,undefined,true);
  assert.throws(()=>runCommand({...run,tournament:t},org,{action:"configure",rules,thirdPlace:false}),/locked/);
  run=runCommand(run,org,{action:"configure",rules,thirdPlace:false});
  assert.equal(privateView(run,org).thirdPlace,false);
  assert.equal(finish(make(5,"single-elimination")).fixtures.length,4);
});

test("17–32 teams have collision-free bracket IDs, correct byes, verified feeders and a final",()=>{
  for(let n=17;n<=32;n++){
    const t=make(n,"single-elimination"),bracket=knockoutBracket(t);
    assert.equal(bracket.length,n-1);
    assert.equal(new Set(bracket.map(row=>row.id)).size,n-1);
    assert.equal(currentStage(t),"round-of-32");
    assert.equal(nextTeamRound(currentStage(t)),"round of 16");
    const opening=t.fixtures.flatMap(f=>[f.state.sides.a.name,f.state.sides.b.name]);
    assert.deepEqual(namesFor(n).filter(name=>!opening.includes(name)),namesFor(32-n));
    const seen=new Set(),linked=new Set();
    for(const node of bracket){
      for(const side of node.sides)if(side.from){assert.ok(seen.has(side.from));assert.ok(!linked.has(side.from));linked.add(side.from);}
      seen.add(node.id);
    }
    assert.equal(linked.size,n-2);
    const played=finish(t);
    assert.equal(currentStage(played),"final");
    assert.equal(played.fixtures.length,n-1);
    assert.ok(played.fixtures.every(f=>f.state.verified));
    assert.ok(tournamentWinner(played));
    assert.equal(new Set(played.fixtures.map(row=>row.id)).size,n-1);
  }
  const t=make(32,"single-elimination");
  assert.deepEqual(t.fixtures.map(f=>f.id),Array.from({length:16},(_,i)=>"R32-"+(i+1)));
  const played=finish(newSeededTournament(t.seedOrder,rules,"single-elimination",2,undefined,true));
  assert.deepEqual(Object.fromEntries(["round-of-32","round-of-16","quarter","semi","final"].map(stage=>[stage,played.fixtures.filter(f=>f.stage===stage).length])),{"round-of-32":16,"round-of-16":8,quarter:4,semi:2,final:2});
  assert.equal(played.fixtures.at(-1).placement,"third-place");
  assert.throws(()=>readTeamField(namesFor(33),"single-elimination"),/2 to 32/);
});
test("expanded pools default to four, remain bounded, and publish all 32 teams and qualifiers",()=>{
  const names=namesFor(32),run=createPrivateRun("2027-02-01",rules,"pools-knockout",names);
  assert.equal(run.poolCount,4);
  assert.deepEqual(teamGroupCounts("pools-knockout",32),[4]);
  assert.throws(()=>createPrivateRun(run.eventDate,rules,"pools-knockout",names,2),/four pools/);
  const t=newSeededTournament(practiceSeedOrder(names,rules),rules,"pools-knockout");
  assert.equal(t.fixtures.length,112);
  assert.deepEqual(Object.values(t.groups).map(group=>group.length),[8,8,8,8]);
  const played=finish(t);
  assert.equal(played.fixtures.length,119);
  const result=buildTeamResult({...run,tournament:played},{revision:1,replaces:null,name:"Expanded cup",division:"division",timezone:"UTC"});
  assert.ok(result);
  assert.deepEqual(result.standings.map(group=>group.rows.length),[8,8,8,8]);
  assert.ok(result.champion);
});

test("32-team court allocation packs multiple disjoint ties into the chosen day",()=>{
  const names=namesFor(32),largeRules={...rules,maxRoster:3,courtCount:8};
  const field=practiceSeedOrder(names,largeRules),org={organiser:true,person:"org"};
  let run={...createPrivateRun("2027-02-01",largeRules,"single-elimination",names),tournament:newSeededTournament(field,largeRules,"single-elimination")};
  for(const row of run.registration){
    row.members=field.find(team=>team.name===row.name).players.map(player=>({...player,person:String(player.id)}));
    row.captain=row.members[0].person;row.checkedIn=true;
  }
  const act=(action,fields,actor=org)=>{run=runCommand(run,actor,{action,...fields});};
  for(const f of run.tournament.fixtures){
    for(const side of ["a","b"]){
      const name=f.state.sides[side].name,person=run.registration.find(row=>row.name===name).captain;
      act("submit-lineup",{fixture:f.id,lineup:suggestLineup(f.state,side)},{organiser:false,person});
    }
    act("lock-lineups",{fixture:f.id});
    act("schedule",{fixture:f.id,day:0,start:540});
  }
  const slots=run.tournament.fixtures.flatMap(f=>Object.entries(f.state.courts).map(([id,slot])=>({...slot,fixture:f.id,players:["a","b"].flatMap(side=>f.state.submitted[side][id])})));
  assert.equal(slots.length,48);
  assert.ok(slots.every(s=>s.day===0&&s.start+s.minutes<=1200));
  assert.ok(slots.some(a=>slots.some(b=>a.fixture!==b.fixture&&a.start===b.start)));
  assert.ok(new Set(slots.map(s=>s.court)).size>1);
  for(const a of slots)for(const b of slots)if(a!==b){
    if(a.court===b.court)assert.ok(a.start>=b.start+b.minutes||b.start>=a.start+a.minutes);
    if(a.players.some(p=>b.players.includes(p)))assert.ok(a.start>=b.start+b.minutes+largeRules.rest||b.start>=a.start+a.minutes+largeRules.rest);
  }
});

test("32-team four-pool field schedules all 336 match lines in two configured days",()=>{
  const names=namesFor(32),largeRules={...rules,maxRoster:3,courtCount:8};
  const field=practiceSeedOrder(names,largeRules),org={organiser:true,person:"org"};
  let run={...createPrivateRun("2027-02-01",largeRules,"pools-knockout",names),tournament:newSeededTournament(field,largeRules,"pools-knockout")};
  for(const row of run.registration){
    row.members=field.find(team=>team.name===row.name).players.map(player=>({...player,person:String(player.id)}));
    row.captain=row.members[0].person;row.checkedIn=true;
  }
  const act=(action,fields,actor=org)=>{run=runCommand(run,actor,{action,...fields});};
  const round=f=>Number(f.label.match(/Round (\d+)/)[1]);
  for(const f of [...run.tournament.fixtures].sort((a,b)=>round(a)-round(b))){
    for(const side of ["a","b"]){
      const team=run.registration.find(row=>row.name===f.state.sides[side].name);
      act("submit-lineup",{fixture:f.id,lineup:suggestLineup(f.state,side)},{organiser:false,person:team.captain});
    }
    act("lock-lineups",{fixture:f.id});
    act("schedule",{fixture:f.id,day:round(f)<=4?0:1,start:540});
  }
  const slots=run.tournament.fixtures.flatMap(f=>Object.entries(f.state.courts).map(([id,slot])=>({...slot,fixture:f.id,players:["a","b"].flatMap(side=>f.state.submitted[side][id])})));
  assert.equal(slots.length,336);
  assert.equal(slots.filter(s=>s.day===0).length,192);
  assert.equal(slots.filter(s=>s.day===1).length,144);
  assert.ok(slots.every(s=>s.start>=540&&s.start+s.minutes<=1200));
  for(const a of slots)for(const b of slots)if(a!==b){
    const start=a.day*1440+a.start,other=b.day*1440+b.start;
    if(a.court===b.court)assert.ok(start>=other+b.minutes||other>=start+a.minutes);
    if(a.players.some(p=>b.players.includes(p)))assert.ok(start>=other+b.minutes+largeRules.rest||other>=start+a.minutes+largeRules.rest);
  }
});

for(const fieldSize of [6,16,32])test("saved venue allocator uses irregular hours, reservations and cross-division players for "+fieldSize+" teams",()=>{
  const names=namesFor(fieldSize),largeRules={...rules,maxRoster:3,courtCount:8};
  const field=practiceSeedOrder(names,largeRules),org={organiser:true,person:"org"};
  let run={...createPrivateRun("2027-02-01",largeRules,"single-elimination",names),tournament:newSeededTournament(field,largeRules,"single-elimination")};
  for(const row of run.registration){
    row.members=field.find(team=>team.name===row.name).players.map(player=>({...player,person:"passport-"+player.id}));
    row.captain=row.members[0].person;row.checkedIn=true;
  }
  const fixture=run.tournament.fixtures[0];
  for(const side of ["a","b"]){
    const person=run.registration.find(row=>row.name===fixture.state.sides[side].name).captain;
    run=runCommand(run,{organiser:false,person},{action:"submit-lineup",fixture:fixture.id,lineup:suggestLineup(fixture.state,side)});
  }
  run=runCommand(run,org,{action:"lock-lineups",fixture:fixture.id});
  const locked=run.tournament.fixtures[0].state;
  const firstPerson="passport-"+Object.values(locked.submitted.a)[0][0];
  const date="2027-02-03",plan={id:"test",name:"Irregular",days:[date],courts:[{id:"one",name:"Court 1"},{id:"two",name:"Court 2"},{id:"three",name:"Court 3"}],
    windows:[{date,court:"one",start:423,end:650},{date,court:"two",start:431,end:650},{date,court:"three",start:1251,end:1430}],
    bookings:[{id:"reserve",name:"Practice",date,court:"one",start:423,minutes:227}],rules:[],placements:[]};
  const peers=[{id:"other",division:"singles",date,court:"Court 2",start:431,minutes:31,rest:17,players:[firstPerson],status:"scheduled"}];
  const availability=teamVenueAvailability(run,plan,peers,"UTC");
  assert.deepEqual(availability.days,[{day:2,opening:423,closing:1430}]);
  const before=serializePrivateRun(run);
  assert.throws(()=>runCommand(run,org,{action:"schedule",fixture:fixture.id,day:0,start:423},undefined,undefined,undefined,availability),/No conflict-free/);
  assert.equal(serializePrivateRun(run),before);
  const scheduled=runCommand(run,org,{action:"schedule",fixture:fixture.id,day:2,start:423},undefined,undefined,undefined,availability);
  const booked=teamBookings(scheduled);
  assert.equal(booked.length,3);
  assert.equal(sharedCourtIssue(booked,peers),undefined);
  assert.ok(booked.every(b=>b.date===date&&b.court!=="Court 1"&&(b.court==="Court 2"?b.start>=462&&b.start+b.minutes<=650:b.court==="Court 3"&&b.start>=1251&&b.start+b.minutes<=1430)));
  assert.ok(booked.some(b=>b.start<540));
  assert.ok(booked.filter(b=>b.players.includes(firstPerson)).every(b=>b.start>=479));
  const duty=[{...peers[0],players:["unrelated"],official:{account:"ref-account",person:firstPerson}}];
  const dutyScheduled=runCommand(run,org,{action:"schedule",fixture:fixture.id,day:2,start:423},undefined,undefined,undefined,teamVenueAvailability(run,plan,duty,"UTC"));
  assert.ok(teamBookings(dutyScheduled).filter(b=>b.players.includes(firstPerson)).every(b=>b.start>=479),"A team player assigned as referee cannot be double booked");
  const completed=[{...peers[0],status:"complete",finishedAt:date+"T08:17:30Z"}];
  const recovered=runCommand(run,org,{action:"schedule",fixture:fixture.id,day:2,start:423},undefined,undefined,undefined,teamVenueAvailability(run,plan,completed,"UTC"));
  assert.ok(teamBookings(recovered).filter(b=>b.players.includes(firstPerson)).every(b=>b.start>=515),"Actual completion rest rounded up");
  const evening={...plan,windows:[{date,court:"three",start:1251,end:1430}],bookings:[]};
  const eveningAvail=teamVenueAvailability(run,evening,[],"UTC");
  const late=runCommand(run,org,{action:"schedule",fixture:fixture.id,day:2,start:1251},undefined,undefined,undefined,eveningAvail);
  assert.ok(teamBookings(late).every(b=>b.start>=1251&&b.start+b.minutes<=1430));
  const impossible={...evening,windows:[{date,court:"three",start:1251,end:1252}]};
  assert.throws(()=>runCommand(run,org,{action:"schedule",fixture:fixture.id,day:2,start:1251},undefined,undefined,undefined,teamVenueAvailability(run,impossible,[],"UTC")),/No conflict-free/);
  assert.equal(serializePrivateRun(run),before);
});


test("team identity evidence blocks uncertain cross-division overlap but not unrelated team lines",()=>{
  const names=namesFor(2),r={...rules,maxRoster:3,courtCount:3};
  const field=practiceSeedOrder(names,r),org={organiser:true,person:"org"};
  let run={...createPrivateRun("2027-02-01",r,"single-elimination",names),tournament:newSeededTournament(field,r,"single-elimination")};
  for(const row of run.registration){
    row.members=field.find(team=>team.name===row.name).players.map(player=>({...player,person:"passport-"+player.id}));
    row.captain=row.members[0].person;row.checkedIn=true;
  }
  const f=run.tournament.fixtures[0];
  for(const side of ["a","b"]){
    const person=run.registration.find(row=>row.name===f.state.sides[side].name).captain;
    run=runCommand(run,{organiser:false,person},{action:"submit-lineup",fixture:f.id,lineup:suggestLineup(f.state,side)});
  }
  run=runCommand(run,org,{action:"lock-lineups",fixture:f.id});
  const locked=run.tournament.fixtures[0].state;
  const id=Object.values(locked.submitted.a)[0][0];
  const member=run.registration.flatMap(t=>t.members).find(p=>p.id===id);
  member.person="guest:manual"; member.manual=true;
  const date=run.eventDate,plan={id:"test",name:"Day",days:[date],courts:[{id:"one",name:"Court 1"},{id:"two",name:"Court 2"},{id:"three",name:"Court 3"}],
    windows:["one","two","three"].map(court=>({date,court,start:420,end:900})),bookings:[],rules:[],placements:[]};
  const peer={id:"singles",division:"singles",date,court:"Court 3",start:420,minutes:20,rest:15,players:["other-person","@passport-entry"],status:"scheduled"};
  const legacy=runCommand(run,org,{action:"schedule",fixture:f.id});
  assert.ok(teamBookings(legacy).every(b=>b.start>=540),"No saved plan preserves legacy hours");
  const scheduled=runCommand(run,org,{action:"schedule",fixture:f.id,day:0,start:420},undefined,undefined,undefined,teamVenueAvailability(run,plan,[peer],"UTC"));
  const guest=teamBookings(scheduled).find(b=>b.players.includes("guest:manual"));
  assert.ok(guest.players.includes("@unlinked-organiser-entry"));
  assert.ok(guest.start>=455);
  assert.equal(sharedCourtIssue(teamBookings(scheduled),[peer]),undefined);
  const overlap={...guest,court:"Court 1",start:420,rest:10};
  assert.match(sharedCourtIssue([overlap],[peer]),/Unlinked organiser players/);
  assert.equal(bookingParticipantOverlap(overlap,{...peer,division:"teams"}),false);
  assert.equal(bookingParticipantOverlap(overlap,{...peer,division:"teams",players:["guest:manual"]}),true);
  const completed={...peer,status:"complete",finishedAt:date+"T07:30:00Z"};
  assert.match(startRecoveryIssue(overlap,[completed],date+"T07:40:00Z"),/more rest/);
  assert.match(moveRecoveryIssue([overlap],[completed],"UTC"),/shorten/);
  const linked=teamBookings(scheduled).find(b=>b.players.includes("@passport-entry"));
  const unknown={...peer,players:externalBookingPlayerKeys("external-key")};
  assert.equal(bookingParticipantOverlap(linked,unknown),true);
  const unrelated={...peer,players:externalBookingPlayerKeys("external-key","unrelated")};
  assert.equal(bookingParticipantOverlap(overlap,unrelated),true);
  assert.equal(bookingParticipantOverlap(linked,{...peer,players:externalBookingPlayerKeys("external-key",linked.players.find(p=>p.startsWith("passport-")))}),true);
});

test("official duty conflicts compare accounts and verified people across both match types",()=>{
  const date="2027-02-01",base={date,start:540,minutes:20,rest:7,status:"scheduled"};
  const a={...base,id:"t/line",division:"teams",court:"Court 1",players:["alice","bob"],official:{account:"ref-account",person:"ref-person"}};
  const b={...base,id:"s",division:"singles",court:"Court 2",players:["charlie","dana"],official:{account:"ref-account",person:"ref-person"}};
  assert.match(officialBookingIssue([a],[a,b]),/referee is already booked/i);
  assert.match(officialBookingIssue([b],[a,b]),/referee is already booked/i);
  const secondAccount={...b,official:{account:"other-account",person:"ref-person"}};
  assert.equal(officialRoleOverlap(a,secondAccount),true);
  const unresolvedAccount={...b,official:{account:"ref-account"}};
  assert.equal(officialRoleOverlap(a,unresolvedAccount),true);
  assert.equal(officialBookingIssue([a],[a,{...b,start:560}]),undefined,"Back-to-back duties are allowed");
  const playing={...b,official:undefined,players:["ref-person","dana"]};
  assert.match(officialBookingIssue([a],[playing]),/already booked/);
  assert.match(officialBookingIssue([playing],[a]),/already booked/);
  assert.match(officialBookingIssue([a],[{...playing,start:560}]),/already booked/);
  assert.equal(officialBookingIssue([a],[{...playing,start:567}]),undefined);
  assert.match(officialBookingIssue([{...a,players:["ref-person","bob"]}],[]),/not playing/);
  assert.equal(officialBookingIssue([a],[{...a,id:"another",players:["x"],official:{account:"unique",person:"unique"}}]),undefined);
  assert.match(startRecoveryIssue({...a,status:"playing"},[{...playing,status:"playing",start:480}],date+"T09:00:00Z"),/referee is already/);
  assert.match(startRecoveryIssue(a,[{...playing,status:"complete",finishedAt:date+"T08:58:00Z"}],date+"T09:00:00Z"),/more rest/);
  assert.match(moveRecoveryIssue([a],[{...playing,status:"complete",finishedAt:date+"T08:58:00Z"}],"UTC"),/shorten/);
  assert.equal(changedBookings([{...a,official:undefined}],[a]).length,1,"Assignment itself dirties a booking");
  assert.equal(changedBookings([a],[{...a,official:undefined}]).length,1);
  assert.equal(officialBookingIssue([a],[{...b,date:"2027-02-02"}]),undefined);
  assert.equal(officialBookingIssue([a],[{...b,status:"complete"}]),undefined,"Released official duty does not retain a planned reservation");
  const late={...a,start:1430,minutes:20};
  assert.match(officialBookingIssue([late],[{...b,date:"2027-02-02",start:0}]),/already booked/);
});

test("official identity is extracted from actual team and individual state",()=>{
  const date="2027-02-01",assignment={account:"ref-account",assignedBy:"desk",name:"Ref"};
  const map=new Map([["ref-account","ref-person"]]);
  const run={...createPrivateRun(date,rules,"single-elimination",namesFor(2)),tournament:newSeededTournament(practiceSeedOrder(namesFor(2),rules),rules,"single-elimination")};
  const f=run.tournament.fixtures[0],line=rules.slots[0].id;
  f.state.courts[line]={day:0,start:540,court:1,minutes:12};
  f.state.officiating={[line]:{assigned:assignment}};
  const team=teamBookings(run,map)[0];
  assert.deepEqual(team.official,{account:"ref-account",person:"ref-person"});
  const single={pairs:[{id:"a"},{id:"b"}],matches:[{id:"s",a:0,b:1,court:"Court 2",time:"09:00",round:1,official:assignment}],courtMinutes:{play:20}};
  const booking=divisionBookings("singles",date,single,new Map([["a",["alice"]],["b",["bob"]]]),undefined,map)[0];
  assert.deepEqual(booking.official,team.official);
  assert.match(officialBookingIssue([booking],[team]),/already booked/);
});
