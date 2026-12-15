import {beginChampionship,commandChampionship} from "../src/lib/rehearsal/championship-drill.ts";
import assert from "node:assert/strict";
import {test} from "node:test";
import { dependencies, gameLines, makeDraw, playDraw, resolve, slotId, standings } from "../src/lib/rehearsal/draw.ts";
import { customSample, sample } from "../src/lib/rehearsal/fixture.ts";
import { absolute, makeRoom, moveSlots, scanConflicts, suggestTimes, timingIssue } from "../src/lib/rehearsal/schedule.ts";
import { changeRequiredDay, changeTeamLineup, createRehearsal, exchangeSeeds, forceUpset, keepGroup, moveEntrant, nextRound, projection, replay, replaceSettings, resultsFor, runAll, withdraw } from "../src/lib/rehearsal/session.ts";
import { modelAction, readNewtonAction, readNewtonContext } from "../src/lib/rehearsal/assistant.ts";
import { readCommand } from "../src/lib/rehearsal/commands.ts";
import { editRehearsalGroups, rehearsalPoolCounts } from "../src/lib/rehearsal/session.ts";
import { balancedGroups } from "../src/lib/tournaments/group-edits.ts";

test("private draw applies four balanced pools and scoring rules together",()=>{
  const input={id:"test",name:"Private doubles",kind:"doubles",format:"pools",capacity:13,entry:{mode:"open"}};
  const initial=createRehearsal(customSample([input],"2027-05-07",8,false));
  const division=initial.draw.divisions[0];
  assert.ok(rehearsalPoolCounts(division).includes(4));
  const groups=balancedGroups(division.entries.map(entry=>entry.id),4);
  const scoring={mode:"league",win:4,loss:1,countback:"head-to-head"};
  const edited=editRehearsalGroups(initial,division.id,groups,scoring);
  assert.ok(!edited.error,edited.error);
  assert.deepEqual(edited.state.draw.groups.map(group=>group.entries.length).sort((a,b)=>b-a),[4,3,3,3]);
  assert.ok(edited.state.draw.groups.every(group=>group.scoring?.win===4&&group.scoring?.countback==="head-to-head"));
  assert.equal(initial.draw.divisions[0].leagueScoring,undefined);
  const played=nextRound(edited.state,division.id).state;
  assert.match(editRehearsalGroups(played,division.id,groups,scoring).error,/locked/i);
});

test("non-power-of-two double elimination eliminates everyone except the champion with two losses",()=>{
  for(const n of [2,3,5,7,8,12,16,30,48,96,125]){
    const fixture=customSample([{id:"test",name:"Double elimination",kind:"singles",format:"double-elimination",capacity:n,entry:{mode:"open"}}],"2027-05-07",8,false);
    const draw=makeDraw(fixture.divisions);
    assert.equal(draw.games.length,2*n-1,String(n));
    for(const seed of [123,456,789]){
      const results=playDraw(draw,null,seed);
      const losses=new Map(fixture.divisions[0].entries.map(e=>[e.id,0]));
      for(const r of results.values()) {
        assert.notEqual(r.a.id,r.b.id,String(n));
        losses.set(r.loser.id,losses.get(r.loser.id)+1);
      }
      const grand=draw.games.find(g=>g.stage==="Grand final"),reset=draw.games.find(g=>g.onlyIfBWon);
      assert.equal(results.has(reset.id),results.get(grand.id).winner.id===results.get(grand.id).b.id);
      const champion=(results.get(reset.id)??results.get(grand.id)).winner.id;
      assert.ok([...losses].every(([id,v])=>id===champion?v===0||v===1:v===2),String(n));
    }
  }
});

test("all mixed formats together place every championship slot and respect courts, player rest, and feeder order",()=>{
  const lab=createRehearsal(sample("championship"));
  const {draw,fixture,schedule,settings}=lab;
  const people=[...draw.entries.values()].flatMap(e=>e.players);
  assert.equal(new Set(people).size,1500);
  assert.equal(people.length,2244);
  assert.ok(draw.divisions.some(d=>d.unit==="teams"));
  assert.equal(new Set(draw.divisions.map(d=>d.format)).size,4);
  assert.equal(schedule.unplaced.length,0);
  assert.equal(schedule.slots.size,draw.games.reduce((n,g)=>n+gameLines(g),0));
  assert.ok(schedule.slots.size>3000);
  const result=projection(lab);
  assert.equal(scanConflicts(draw,schedule,result,settings.rest).length,0);
  const known=new Map();
  const risks=scanConflicts(draw,schedule,known,settings.rest);
  assert.ok(risks.some(x=>x.kind==="possible"));
  assert.equal(risks.some(x=>x.kind==="confirmed"),false);
  const courts=new Map();
  for(const slot of schedule.slots.values()){
    const game=draw.byId.get(slot.game);
    const required=draw.divisions.find(d=>d.id===game.division).requiredDay;
    assert.equal(timingIssue(slot,settings,fixture.days.length,required),null);
    for(const d of dependencies(draw,game)){
      const prior=draw.byId.get(d);
      for(let i=0;i<gameLines(prior);i++){
        const upstream=schedule.slots.get(slotId(prior,i));
        assert.ok(upstream&&absolute(upstream)+upstream.minutes+settings.rest<=absolute(slot));
      }
    }
    const list=courts.get(slot.court)??[];
    list.push(slot);courts.set(slot.court,list);
  }
  for(const list of courts.values()){
    list.sort((a,b)=>absolute(a)-absolute(b));
    for(let i=1;i<list.length;i++)assert.ok(absolute(list[i-1])+list[i-1].minutes<=absolute(list[i]));
  }
  assert.deepEqual(resultsFor(runAll(lab)),result);
  assert.equal(resultsFor(replay(runAll(lab))).size,0);
  assert.equal(fixture.settings.blocks.some(b=>b.name.includes("final")),true);
});

test("undersized championship reports all missing slots and propagates dependency failures",()=>{
  const lab=createRehearsal(sample("championship",true));
  assert.ok(lab.schedule.unplaced.length>2000);
  assert.equal(lab.schedule.slots.size+lab.schedule.unplaced.length,lab.draw.games.reduce((n,g)=>n+gameLines(g),0));
  assert.ok(lab.schedule.unplaced.some(s=>s.reason.includes("earlier match")));
  assert.ok(lab.schedule.unplaced.some(s=>s.reason.includes("No court time")));
});

test("pool moves and reseeding lock only the divisions that have started",()=>{
  const initial=createRehearsal(sample("championship"));
  const lab=nextRound(initial,"open").state;
  const groups=lab.draw.groups.filter(g=>g.division==="senior"),original=groups[0].entries[0],other=groups[1].entries[0];
  const edit={division:"senior",entry:original.id,group:1,swap:other.id};
  assert.equal(moveEntrant(keepGroup(lab,groups[1].id),edit),null);
  assert.equal(moveEntrant(nextRound(lab,"senior").state,edit),null);
  const next=moveEntrant(lab,edit);
  assert.ok(next);
  assert.ok(next.draw.groupById.get(groups[1].id).entries.some(e=>e.id===original.id));
  const untouched=lab.draw.games.find(g=>g.division==="open"&&lab.played.has(g.id));
  assert.deepEqual(resultsFor(next).get(untouched.id),resultsFor(lab).get(untouched.id));
  const seed={division:"open",a:"open-entry-1",b:"open-entry-4"};
  assert.equal(exchangeSeeds(lab,seed),null);
  assert.equal(exchangeSeeds(initial,seed).draw.entries.get("open-entry-4").seed,1);

});

test("step-by-step results advance pool entrants and team lines have valid adjudication",()=>{
  let lab=createRehearsal(sample("small"));
  const first=nextRound(lab,"senior");
  assert.ok(first.count>0);
  lab=first.state;
  const group=lab.draw.groups[0],before=resultsFor(lab);
  assert.ok(standings(group,before).some(row=>row.wins>0));
  assert.equal(resolve(lab.draw,{type:"qualifier",id:group.id,position:0},before),undefined);
  lab=nextRound(nextRound(lab,"senior").state,"senior").state;
  assert.ok(resolve(lab.draw,{type:"qualifier",id:group.id,position:0},resultsFor(lab)));
  const all=resultsFor(runAll(lab)),tie=lab.draw.games.find(g=>g.team);
  assert.equal(all.get(tie.id).scores.length,3);
  const oldTeam=lab.draw.divisions.find(d=>d.id==="teams").entries[0];
  const edited=changeTeamLineup(lab,"teams",oldTeam.id,0,6);
  assert.equal(edited.draw.entries.get(oldTeam.id).players[0],oldTeam.players[6]);
  const fresh=createRehearsal(sample("small"));
  const withdrawal=withdraw(fresh,group.entries[0].id);
  assert.ok([...projection(withdrawal).values()].some(r=>r.walkover&&r.loser.id===group.entries[0].id));
  assert.equal(withdraw(lab,group.entries[0].id),null);
  const upset=forceUpset(fresh,"senior");
  const outcome=projection(upset).get(upset.upset);
  assert.ok(outcome.winner.seed>outcome.loser.seed);
});

test("manual moves provide checked alternatives and a court closure does not discard a kept time",()=>{
  const lab=createRehearsal(sample("small"));
  const slot=[...lab.schedule.slots.values()].find(s=>s.game.startsWith("senior-group-0-r2"));
  assert.ok(moveSlots(lab.fixture,lab.draw,lab.schedule,lab.settings,projection(lab),[slot.id],{...slot,day:1}).error);
  const alternatives=suggestTimes(lab.fixture,lab.draw,lab.schedule,lab.settings,projection(lab),[slot.id],{day:1,court:slot.court,start:slot.start});
  assert.ok(alternatives.length>0&&alternatives.length<=3);
  const selected=moveSlots(lab.fixture,lab.draw,lab.schedule,lab.settings,projection(lab),[slot.id],alternatives[0]);
  assert.ok(!("error" in selected));
  assert.equal(selected.changed[0].pinned,true);
  assert.equal([...selected.schedule.slots].filter(([id,s])=>s!==lab.schedule.slots.get(id)).length,1);
  const held={...lab,schedule:selected.schedule},s=selected.changed[0];
  const closure=replaceSettings(held,{...lab.settings,blocks:[...lab.settings.blocks,{day:s.day,court:s.court,start:0,end:1440,name:"Closure"}]});
  assert.deepEqual(closure.schedule.slots.get(s.id),s);
  assert.ok(closure.schedule.unplaced.some(x=>x.id===s.id&&x.reason.includes("reserved")));
  const group=lab.draw.groups[1];
  const ids=group.games.map(g=>slotId(g,0));
  const room=makeRoom(lab.fixture,lab.draw,lab.schedule,lab.settings,projection(lab),lab.played,ids,{day:0,start:780});
  assert.ok(room);
  assert.equal(Math.min(...ids.map(id=>room.slots.get(id).start)),780);
  assert.deepEqual(lab.settings.blocks,lab.fixture.settings.blocks);
  const anotherDay=changeRequiredDay(lab,"senior",1);
  assert.ok([...anotherDay.schedule.slots.values()].filter(s=>anotherDay.draw.byId.get(s.game).division==="senior").every(s=>s.day===1));
});

test("Newton can only propose a bounded, checked rehearsal operation",()=>{
  const lab=createRehearsal(sample("small"));
  const d=lab.draw.divisions[0];
  const command=readCommand("Keep Seniors Doubles on Saturday",lab.fixture,lab.draw.divisions,lab.draw.groups,lab.schedule,d.id,0);
  assert.deepEqual(command,{type:"require-day",division:d.id,day:0});
  const group=readCommand("Move Group B after lunch, but keep the final where it is",lab.fixture,lab.draw.divisions,lab.draw.groups,lab.schedule,d.id,0);
  assert.equal(group.type,"move");
  assert.equal(group.start,780);
  const context=readNewtonContext({request:"Please set aside Centre Court",divisions:[d.name],groups:["Group A","Group B"],courts:["Centre Court"],days:["Saturday","Sunday"],activeDay:0,activeDivision:0});
  assert.ok(context);
  assert.equal(readNewtonContext({...context,request:"x".repeat(181)}),null);
  assert.equal(readNewtonAction({type:"publish",day:0},context),null);
  assert.equal(readNewtonAction({type:"move-group",group:999,day:0,start:12},context),null);
  assert.deepEqual(modelAction({response:'{"type":"reserve","court":0,"day":1,"start":960,"minutes":60,"label":"Final"}'},context),
    {type:"reserve",court:0,day:1,start:960,minutes:60,label:"Final"});
  assert.equal(modelAction({response:'{"type":"reserve","court":0,"day":1,"start":1410,"minutes":60,"label":"Final"}'},context),null);
});

test("phone match-day drill uses two days, preserves the in-play slot and replaces the practice edition",()=>{
  let state=beginChampionship("disrupted","match-day");
  function advance(){const result=commandChampionship(state,{type:state.step});assert.ok(!("error" in result),result.error);state=result.value;}
  assert.equal(state.step,"checkIn");
  advance();advance();
  assert.equal(state.lab.fixture.participants,16);
  assert.equal(state.lab.draw.divisions.length,2);
  assert.equal(state.lab.fixture.courts.length,2);
  assert.deepEqual([...new Set([...state.lab.schedule.slots.values()].map(s=>s.day))].sort(),[0,1]);
  advance();
  const inPlay=state.incident.slot;
  const before=state.lab.schedule;
  advance();
  assert.equal(state.lab.schedule,before);
  assert.ok(state.delay.moves.length>0);
  advance();
  const held=state.lab.schedule.slots.get(inPlay.id);
  assert.equal(held.court,inPlay.court);assert.equal(held.start,inPlay.start);
  while(state.step!=="correct")advance();
  const old=state.published;
  assert.equal(old.number,1);assert.equal(old.awards.length,0);assert.equal(old.records.length,24);
  advance();assert.equal(state.published,old);
  advance();assert.equal(state.published.number,2);assert.deepEqual(state.published.awards,[]);
  assert.notEqual(old.winners.find(w=>w.division==="Open doubles").name,state.published.winners.find(w=>w.division==="Open doubles").name);
});
