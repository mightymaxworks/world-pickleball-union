import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { assignCourts,circleDraw,parseOutcome,standings } from "../src/lib/tournaments/round-robin.ts";
import { changeRun,publicResultFor,publicResultIds,runChoices,runWorkspace,tournamentRunReady } from "../src/lib/tournaments/service.ts";
import { createEvent,changeEvent } from "../src/lib/events/service.ts";
import { newDivision } from "../src/lib/events/competition.ts";
import { saveSchedule } from "../src/lib/scheduling/service.ts";
import { defaultPlan } from "../src/lib/scheduling/planner.ts";
import { acceptEntry,entryFor,entryPlayer,openRegistration,registrationFor,startEntry } from "../src/lib/entries/service.ts";

test("round robin creates every matchup once with no concurrent pair and handles byes",()=>{
 for(const n of [3,4,5,8,16]){
  const matches=circleDraw(n);
  assert.equal(matches.length,n*(n-1)/2);
  assert.equal(new Set(matches.map(m=>[m.a,m.b].sort((a,b)=>a-b).join(":"))).size,matches.length);
  for(const r of new Set(matches.map(m=>m.round))){
   const appearing=matches.filter(m=>m.round===r).flatMap(m=>[m.a,m.b]);
   assert.equal(appearing.length,new Set(appearing).size);
  }
  const scheduled=assignCourts(matches,"09:00",12,["Centre","Court 2"]);
  assert.ok(scheduled);
  assert.equal(scheduled.length,matches.length);
  assert.equal(new Set(scheduled.map(m=>m.time+"|"+m.court)).size,matches.length);
  const keys=scheduled.flatMap(m=>[m.a,m.b].map(p=>p+"|"+m.time));
  assert.equal(new Set(keys).size,keys.length);
 }
 assert.deepEqual(circleDraw(17),[]);
 assert.equal(assignCourts(circleDraw(8),"23:50",15,["1"]),null);
 assert.equal(assignCourts(circleDraw(4),"09:00",15,["One","one"]),null);
});

test("validate completed games and count walkovers without fictitious margin",()=>{
 for(const [a,b] of [[11,9],[11,0],[12,10],[10,12],[20,18]])assert.ok(parseOutcome({kind:"score",a,b}));
 for(const [a,b] of [[10,8],[11,10],[12,8],[10,10],[11,-1],[11,2.5]])assert.equal(parseOutcome({kind:"score",a,b}),null);
 const set=circleDraw(3).map(m=>({...m,outcome:{kind:"walkover",winner:"a"}}));
 assert.ok(standings(3,set).every(r=>r.difference===0));
 const balanced=[{a:0,b:1,outcome:{kind:"score",a:11,b:9}},{a:1,b:2,outcome:{kind:"score",a:11,b:9}},{a:2,b:0,outcome:{kind:"score",a:11,b:9}}];
 assert.deepEqual(standings(3,balanced).map(r=>r.place),[1,1,1]);
});

const binding=Symbol.for("__cloudflare-context__");
async function fixture(t,format="round-robin",pairCount=4){
 const db=new DatabaseSync(":memory:");
 for(const name of ["identity-foundation-v1","passwordless-auth-v1","passwordless-auth-v2","passwordless-auth-v3","event-studio-v1","event-sanction-v1","event-entries-v1","event-schedule-v1","tournament-run-v1"]){
  db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8"));
 }
 globalThis[binding]={env:{WPU_DB:{prepare:q=>({bind:(...params)=>({all:async()=>({results:db.prepare(q).all(...params)})})})}}};
 t.after(()=>{db.close();delete globalThis[binding];});
 db.exec("INSERT INTO wpu_organisations(id,name,status) VALUES('one','Host','verified'),('two','Other','verified')");
 for(let i=1;i<=pairCount*2;i++){
  db.prepare("INSERT INTO wpu_persons(id,display_name,birth_date,gender) VALUES(?,?,?,?)")
    .run("p"+i,"Fixture player "+i,"1990-05-12",i%2===1?"female":"male");
  db.prepare("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)").run("a"+i,"p"+i,"a"+i);
  db.prepare("INSERT INTO wpu_player_profiles(person_id,public_player_code) VALUES(?,?)").run("p"+i,"WPU-TEST-"+i);
  db.prepare("INSERT INTO wpu_auth_emails(email_normalized,account_id,verified_at) VALUES(?,?,?)").run("p"+i+"@example.org","a"+i,"2026-01-01");
 }
 db.exec("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('host','a1','organiser','organisation','one'),('other','a8','organiser','organisation','two')");
 const division={...newDivision("doubles",crypto.randomUUID(),[]),format,capacity:Math.max(6,pairCount),...(format==="pools"?{leagueScoring:{mode:"league",win:3,loss:0}}:{})};
 const draft={title:"Round robin rehearsal",date:new Date(Date.now()+8*86400000).toISOString().slice(0,10),timezone:"Asia/Singapore",venue:"Fixture courts",description:"",activities:[],divisions:[division]};
 const event=await createEvent("a1","one",draft);
 assert.equal((await changeEvent("a1",event.id,event.revision,"publish")).status,"ok");
 assert.equal(await openRegistration("a1",event.id,division.id,{closesAt:Math.floor(Date.now()/1000)+600,contact:"run@example.org",terms:"",amount:0,currency:"SGD"},null),"ok");
 const context=await registrationFor(event.slug,division.id);
 for(let i=1;i<=pairCount*2;i+=2){
  assert.equal(await startEntry(context,await entryPlayer("a"+i)),"ok");
  const invited=await entryFor(context,"p"+i);
  assert.equal(await acceptEntry(context,await entryPlayer("a"+(i+1)),invited.invite),"ok");
 }
 return {db,event,division};
}

test("isolated rehearsal from real entry workflow through verification and a published correction",async t=>{
 const {db,event,division}=await fixture(t);
 const get=()=>runWorkspace("a1",event.id,division.id);
 const pub=()=>publicResultFor(event.slug,division.id);
 const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
 assert.equal(await tournamentRunReady(),true);
 assert.equal((await runChoices("a1",event.id)).length,1);
 assert.deepEqual(await runChoices("a8",event.id),[]);
 assert.equal(await runWorkspace("a8",event.id,division.id),null);
 assert.equal((await changeRun("a8",event.id,division.id,{action:"check-in",revision:0,ids:[]})).status,404);
 assert.equal(await pub(),null);
 const available=await get();
 const ids=available.candidates.slice(0,3).map(p=>p.id);
 assert.equal(available.candidates.length,4);
 assert.equal((await act("check-in",0,{ids:[crypto.randomUUID()]})).status,422);
 const saved=await act("check-in",0,{ids});
 assert.deepEqual(saved.run.state.checkedIn,ids);
 assert.equal((await act("lock",1)).status,409);
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 db.prepare("UPDATE wpu_event_entries SET status='offered',hold_until=unixepoch()+600,queued_at=unixepoch() WHERE event_id=? AND id=?")
   .run(event.id,available.candidates[3].id);
 assert.equal((await act("lock",1)).status,409);
 db.prepare("UPDATE wpu_event_entries SET hold_until=unixepoch()-1 WHERE event_id=? AND id=?").run(event.id,available.candidates[3].id);
 const locked=await act("lock",1);
 assert.equal(locked.run.state.pairs.length,3);
 assert.equal(locked.run.state.matches.length,3);
 assert.equal((await act("check-in",1,{ids})).status,409);
 assert.equal((await act("check-in",2,{ids})).status,409);
 assert.equal((await act("publish",2,{confirmed:true})).status,422);
 let run=(await act("schedule",2,{start:"09:00",minutes:20,courts:["Court 1","Court 2"]})).run;
 assert.ok(run.state.matches.every(m=>m.court&&m.time));
 const matches=run.state.matches;
 run=(await act("score",run.revision,{match:matches[0].id,outcome:{kind:"score",a:11,b:5}})).run;
 assert.equal((await act("schedule",run.revision,{start:"10:00",minutes:20,courts:["Court 1"]})).status,422);
 run=(await act("score",run.revision,{match:matches[1].id,outcome:{kind:"score",a:11,b:9}})).run;
 run=(await act("score",run.revision,{match:matches[2].id,outcome:{kind:"walkover",winner:"a"}})).run;
 assert.equal((await act("publish",run.revision)).status,422);
 run=(await act("publish",run.revision,{confirmed:true})).run;
 const before=await pub();
 assert.deepEqual(await publicResultIds(event.slug),[division.id]);
 assert.equal(before.result.pairs.length,3);
 assert.ok(ids.every(id=>!JSON.stringify(before).includes(id)));
 assert.equal((await act("score",run.revision,{match:matches[0].id,outcome:{kind:"score",a:5,b:11}})).status,422);
 run=(await act("score",run.revision,{match:matches[0].id,outcome:{kind:"score",a:5,b:11},reason:"Corrected from signed score slip"})).run;
 assert.ok(run.revision>run.publishedRevision);
 assert.equal(run.corrections[0].reason,"Corrected from signed score slip");
 assert.deepEqual(await pub(),before);
 run=(await act("publish",run.revision,{confirmed:true})).run;
 const corrected=await pub();
 assert.equal(corrected.revision,run.revision);
 assert.notDeepEqual(corrected.result.standings,before.result.standings);
 assert.doesNotMatch(JSON.stringify(corrected),/signed score slip|example.org|WPU-TEST/);
 const audit=db.prepare("SELECT action,detail_json FROM wpu_tournament_run_audit WHERE event_id=? ORDER BY revision").all(event.id);
 assert.deepEqual(audit.map(a=>a.action),["check-in","lock","schedule","score","score","score","publish","correct","publish"]);
 assert.deepEqual(JSON.parse(audit[7].detail_json).previous,{kind:"score",a:11,b:5});
});

test("live pools share league standings, block changed qualifiers after locking and publish only final results",async t=>{
 const {db,event,division}=await fixture(t,"pools");
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 const get=()=>runWorkspace("a1",event.id,division.id);
 const pub=()=>publicResultFor(event.slug,division.id);
 const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
 const ids=(await get()).candidates.map(p=>p.id);
 assert.equal((await get()).poolFormat,true);
 let run=(await act("check-in",0,{ids})).run;
 run=(await act("lock",run.revision,{advance:2})).run;
 assert.deepEqual(run.state.pools.groups.map(g=>g.length),[2,2]);
 assert.equal(run.state.matches.length,2);
 assert.equal(run.state.scoring.win,3);
 assert.equal((await act("lock-knockout",run.revision,{confirmed:true})).status,422);
 run=(await act("schedule",run.revision,{start:"09:00",minutes:20,courts:["Court 1","Court 2"]})).run;
 const [[first],[second]]=run.state.pools.groups;
 assert.equal((await act("move-pool",run.revision,{from:0,to:1,pair:first,swap:second})).status,422);
 run=(await act("move-pool",run.revision,{from:0,to:1,pair:first,swap:second,confirmed:true})).run;
 assert.equal(run.state.matches.every(m=>!m.time),true);
 run=(await act("schedule",run.revision,{start:"09:00",minutes:20,courts:["Court 1","Court 2"]})).run;
 for(const m of run.state.matches)run=(await act("score",run.revision,{match:m.id,outcome:{kind:"score",a:11,b:7}})).run;
 assert.equal((await act("publish",run.revision,{confirmed:true})).status,422);
 assert.equal((await act("move-pool",run.revision,{from:1,to:0,pair:first,swap:second,confirmed:true})).status,409);
 assert.equal((await act("lock-knockout",run.revision)).status,422);
 run=(await act("lock-knockout",run.revision,{confirmed:true})).run;
 assert.ok(run.state.pools.knockout);
 assert.deepEqual(run.state.matches.filter(m=>m.stage==="knockout").map(m=>m.round),[1,1,2]);
 const membership=new Map(run.state.pools.groups.flatMap((g,i)=>g.map(p=>[p,i])));
 for(const m of run.state.matches.filter(m=>m.stage==="knockout"&&m.round===1))assert.notEqual(membership.get(m.a),membership.get(m.b));
 assert.equal((await act("schedule",run.revision,{stage:"knockout",start:"09:10",minutes:20,courts:["Court 1","Court 2"]})).status,422);
 run=(await act("schedule",run.revision,{stage:"knockout",start:"09:20",minutes:20,courts:["Court 1","Court 2"]})).run;
 const editPool=run.state.matches[0];
 assert.equal((await act("score",run.revision,{match:editPool.id,reason:"Score correction",outcome:{kind:"score",a:7,b:11}})).status,409);
 const final=run.state.matches.at(-1);
 assert.equal((await act("score",run.revision,{match:final.id,outcome:{kind:"score",a:11,b:7}})).status,422);
 for(const id of run.state.matches.filter(m=>m.stage==="knockout").map(m=>m.id)){
  const response=await act("score",run.revision,{match:id,outcome:{kind:"score",a:11,b:7}});
  assert.equal(response.ok,true,response.error);
  run=response.run;
 }
 const firstKnockout=run.state.matches.find(m=>m.stage==="knockout");
 assert.equal((await act("score",run.revision,{match:firstKnockout.id,reason:"Score correction",outcome:{kind:"score",a:7,b:11}})).status,409);
 assert.equal(await pub(),null);
 run=(await act("publish",run.revision,{confirmed:true})).run;
 const published=await pub();
 assert.ok(published.result.final);
 assert.deepEqual(published.result.bracket.seats,run.state.pools.knockout.seats);
 assert.equal(published.result.pools.length,2);
 assert.ok(published.result.pools.every(p=>p.rows[0].leaguePoints===3&&p.rows[0].pointsFor===11));
 assert.ok(ids.every(id=>!JSON.stringify(published).includes(id)));
 assert.doesNotMatch(JSON.stringify(published),/example.org|WPU-TEST/);
});

test("a checked rehearsal move can apply only to the exact real fixture without changing other matches",async t=>{
 const {db,event,division}=await fixture(t,"pools");
 const get=()=>runWorkspace("a1",event.id,division.id);
 const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 const ids=(await get()).candidates.map(p=>p.id);
 let run=(await act("check-in",0,{ids})).run;
 run=(await act("lock",run.revision)).run;
 run=(await act("schedule",run.revision,{start:"09:00",minutes:20,courts:["Court 1","Court 2"]})).run;
 const target=run.state.matches[0],other=run.state.matches[1];
 const plan=defaultPlan(run.eventDate);
 plan.timing={minutes:20,rest:10};
 plan.bookings.push({id:"reserved",name:"Clinic",date:run.eventDate,court:"court-2",start:575,minutes:30});
 assert.equal((await saveSchedule("a1",event.id,0,{plans:[plan]})).status,"ok");
 const proposal={division:division.id,plan:plan.id,eventRevision:event.revision,scheduleRevision:1,a:run.state.pairs[target.a].id,b:run.state.pairs[target.b].id,date:run.eventDate,court:"Court 2",start:620};
 assert.equal((await act("proposed-court-move",run.revision,{proposal})).status,422);
 assert.equal((await act("proposed-court-move",run.revision,{proposal:{...proposal,scheduleRevision:0},confirmed:true})).status,409);
 assert.equal((await act("proposed-court-move",run.revision,{proposal:{...proposal,start:580},confirmed:true})).status,422);
 assert.equal((await act("proposed-court-move",run.revision,{proposal:{...proposal,start:540},confirmed:true})).status,422);
 assert.equal((await act("proposed-court-move",run.revision,{proposal:{...proposal,a:crypto.randomUUID()},confirmed:true})).status,422);
 assert.equal((await get()).revision,run.revision);
 const result=await act("proposed-court-move",run.revision,{proposal,confirmed:true});
 assert.equal(result.ok,true,result.error);
 assert.deepEqual(result.run.state.matches[0],{...target,court:"Court 2",courtId:"court-2",time:"10:20"});
 assert.deepEqual(result.run.state.matches[1],other);
 assert.equal(result.run.publishedRevision,null);
 assert.equal((await act("proposed-court-move",run.revision,{proposal,confirmed:true})).status,409);
 const audited=db.prepare("SELECT action,detail_json FROM wpu_tournament_run_audit ORDER BY revision DESC LIMIT 1").get();
 assert.equal(audited.action,"schedule");
 assert.equal(JSON.parse(audited.detail_json).kind,"rehearsal-move");
});

test("live court edits preview without writing, reject conflicts and record exactly the confirmed changes",async t=>{
 const {db,event,division}=await fixture(t,"pools");
 const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 const get=()=>runWorkspace("a1",event.id,division.id);
 const ids=(await get()).candidates.map(p=>p.id);
 let run=(await act("check-in",0,{ids})).run;
 run=(await act("lock",run.revision)).run;
 const [first,second]=run.state.matches;
 const edit=(match,court,time,extra={})=>act("match-court",run.revision,{match:match.id,court,time,shiftLater:false,...extra});
 const preview=await edit(first,"Court 1","09:00",{minutes:20,preview:true});
 assert.ok(preview.ok,preview.error);
 assert.deepEqual(preview.preview.map(x=>x.after),[{court:"Court 1",time:"09:00"}]);
 assert.equal((await get()).revision,run.revision);
 assert.equal((await edit(first,"Court 1","09:00",{minutes:20})).status,422);
 run=(await edit(first,"Court 1","09:00",{minutes:20,confirmed:true})).run;
 assert.equal((await edit(second," court 1 ","09:15",{preview:true})).status,422);
 run=(await edit(second,"Court 1","09:20",{confirmed:true})).run;
 const delay=await edit(first,"Court 1","09:15",{shiftLater:true,preview:true});
 assert.deepEqual(delay.preview.map(x=>x.after.time),["09:15","09:35"]);
 assert.deepEqual((await get()).state.matches.map(m=>m.time),["09:00","09:20"]);
 run=(await edit(first,"Court 1","09:15",{shiftLater:true,confirmed:true})).run;
 assert.deepEqual(run.state.matches.map(m=>m.time),["09:15","09:35"]);
 run=(await act("start-match",run.revision,{match:first.id})).run;
 assert.ok(run.state.matches[0].startedAt);
 assert.equal((await act("start-match",run.revision,{match:second.id})).status,422);
 assert.equal((await edit(first,"Court 2","10:20",{preview:true})).status,422);
 run=(await act("score",run.revision,{match:first.id,outcome:{kind:"score",a:11,b:7}})).run;
 run=(await edit(second,"Court 2","10:20",{confirmed:true})).run;
 assert.deepEqual(run.state.matches.map(m=>m.time),["09:15","10:20"]);
 assert.equal(run.state.matches[0].outcome.a,11);
 assert.equal(run.publishedRevision,null);
 const audited=db.prepare("SELECT action,detail_json FROM wpu_tournament_run_audit ORDER BY revision DESC LIMIT 1").get();
 assert.equal(audited.action,"schedule");
 assert.equal(JSON.parse(audited.detail_json).changes[0].id,second.id);
});

test("court checks detect closed slots, pair overlap and other divisions",async ()=>{
 const {checkCourtEdit}=await import("../src/lib/tournaments/court-board.ts");
 const day="2026-12-12",plan=defaultPlan(day);
 plan.bookings=[{id:"blocked",name:"Clinic",date:day,court:"court-2",start:600,minutes:30}];
 const matches=circleDraw(4);
 matches[1]={...matches[1],court:"Court 1",time:"09:00"};
 const state={pairs:[{id:"a"},{id:"b"},{id:"c"},{id:"d"}],courtMinutes:{play:20},matches};
 const edit={match:matches[0].id,court:"Court 1",time:"09:05",shiftLater:false};
 const scope={day,division:"open",plan};
 assert.match(checkCourtEdit(state,edit,scope).error,/already booked/);
 assert.match(checkCourtEdit(state,{...edit,court:"Court 2",time:"10:15"},scope).error,/closed or reserved/);
 const peer={name:"Senior doubles",state:{matches:[{id:"peer",a:0,b:1,court:"Court 2",time:"11:00"}],pairs:[{id:"x"},{id:"y"}],courtMinutes:{play:20}}};
 assert.match(checkCourtEdit(state,{...edit,court:"Court 2",time:"11:10"},{...scope,peers:[peer]}).error,/Senior doubles/);
 const players=new Map([["a",["one","two"]],["x",["one","three"]]]);
 assert.match(checkCourtEdit(state,{...edit,court:"Court 1",time:"11:10"},{...scope,peers:[peer],players}).error,/player has another match/);
 assert.equal(checkCourtEdit(state,{...edit,court:"Court 1",time:"11:20"},{...scope,peers:[peer],players}).ok,true);
});

test("best of three validates the deciding game and counts the match once",async()=>{
 const {parseOutcome,outcomeWinner,outcomePoints}=await import("../src/lib/tournaments/round-robin.ts");
 const result={kind:"series",games:[[11,0],[9,11],[9,11]]};
 assert.deepEqual(parseOutcome(result,3),result);
 assert.equal(outcomeWinner(result),"b");
 assert.deepEqual(outcomePoints(result),[29,22]);
 assert.equal(parseOutcome(result,1),null);
 assert.equal(parseOutcome({kind:"series",games:[[11,6],[11,7],[11,8]]},3),null);
 assert.equal(parseOutcome({kind:"series",games:[[11,6],[9,11]]},3),null);
 assert.equal(standings(2,[{id:"m",round:1,a:0,b:1,outcome:result}])[0].wins,1);
});

test("tied pool places use total point difference, not head-to-head or games won",async()=>{
 const {livePoolTables}=await import("../src/lib/tournaments/live-pools.ts");
 const state={pairs:[{label:"A"},{label:"B"},{label:"C"}],matchFormats:{pool:3,knockout:1},pools:{groups:[[0,1,2]],advance:1,seed:"fixture"},matches:[
  {a:0,b:1,pool:0,outcome:{kind:"series",games:[[11,9],[11,9]]}},
  {a:1,b:2,pool:0,outcome:{kind:"series",games:[[11,0],[11,0]]}},
  {a:2,b:0,pool:0,outcome:{kind:"series",games:[[11,9],[11,9]]}},
 ]};
 const table=livePoolTables(state)[0];
 assert.deepEqual(table.rows.map(r=>[r.entry.name,r.wins,r.difference]),[["B",1,18],["A",1,0],["C",1,-18]]);
 assert.equal(table.rows[0].reason,"total-point-difference");
});

test("Live stores the stage formats, rejects an incomplete series and preserves the format of a scored match when updating unplayed matches",async t=>{
 const {db,event,division}=await fixture(t,"pools");
 const get=()=>runWorkspace("a1",event.id,division.id);
 const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 const formats={pool:3,knockout:1};
 let run=(await act("set-match-formats",0,{formats})).run;
 assert.deepEqual(run.state.matchFormats,formats);
 run=(await act("check-in",run.revision,{ids:(await get()).candidates.map(p=>p.id)})).run;
 run=(await act("lock",run.revision)).run;
 assert.deepEqual(run.state.matchFormats,formats);
 run=(await act("schedule",run.revision,{start:"09:00",minutes:30,courts:["Court 1","Court 2"]})).run;
 const match=run.state.matches[0].id;
 assert.equal((await act("score",run.revision,{match,outcome:{kind:"score",a:11,b:7}})).status,422);
 const outcome={kind:"series",games:[[11,0],[9,11],[9,11]]};
 run=(await act("score",run.revision,{match,outcome})).run;
 assert.deepEqual((await get()).state.matches[0].outcome,outcome);
 const scored=run.state.matches.find(m=>m.id===match);
 run=(await act("set-match-formats",run.revision,{formats:{pool:1,knockout:1}})).run;
 assert.deepEqual(run.state.matches.find(m=>m.id===match),scored);
 assert.ok(run.state.matches.filter(m=>m.id!==match).every(m=>m.bestOf===1));
});

test("default live pool points award nine for three match wins and drive the saved qualifier order",async()=>{
 const {livePoolTables,liveKnockoutPreview,poolMatches}=await import("../src/lib/tournaments/live-pools.ts");
 const {publicRun}=await import("../src/lib/tournaments/round-robin.ts");
 const groups=[[0,1,2,3],[4,5,6,7]];
 const pairs=Array.from({length:8},(_,i)=>({id:String(i),label:"Pair "+i}));
 const state={pairs,checkedIn:[],matchFormats:{pool:3,knockout:1},pools:{groups,advance:2,seed:"pool-points"},matches:poolMatches(groups).map(match=>({
  ...match,outcome:{kind:"series",games:match.a<match.b?[[11,9],[11,9]]:[[9,11],[9,11]]}
 }))};
 const tables=livePoolTables(state);
 assert.deepEqual(tables[0].rows.map(r=>[r.entry.pair,r.wins,r.leaguePoints]),[[0,3,9],[1,2,6],[2,1,3],[3,0,0]]);
 const draw=liveKnockoutPreview(state);
 assert.deepEqual(Object.values(draw.entries).sort((a,b)=>a-b),[0,1,4,5]);
 const pools=tables.map(t=>({...t,rows:t.rows.map(({entry,...r})=>({...r,pair:entry.pair}))}));
 const snap=publicRun(state,pools);
 assert.deepEqual(snap.scoring,{mode:"league",win:3,loss:0});
 assert.equal(snap.pools[0].rows[0].leaguePoints,9);
});

test("Live locks the reviewed seeded draw, retains seeds 1–4 across shuffled opponents, and records the receipt",async t=>{
 const {db,event,division}=await fixture(t,"pools",24);
 const {checkLiveKnockout,liveKnockoutQualifiers}=await import("../src/lib/tournaments/live-pools.ts");
 const {firstOpponents,qualifierKey,validateBracket}=await import("../src/lib/rehearsal/pool-draw.ts");
 const {publicRun}=await import("../src/lib/tournaments/round-robin.ts");
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 const get=()=>runWorkspace("a1",event.id,division.id);
 const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
 let run=(await act("check-in",0,{ids:(await get()).candidates.map(p=>p.id)})).run;
 run=(await act("lock",run.revision,{advance:2})).run;
 assert.equal(run.state.pools.groups.length,6);
 run=(await act("schedule",run.revision,{start:"09:00",minutes:12,courts:["Court 1","Court 2","Court 3","Court 4"]})).run;
 for(const match of run.state.matches){
   const scored=await act("score",run.revision,{match:match.id,outcome:{kind:"score",a:match.a<match.b?11:5,b:match.a<match.b?5:11}});
   assert.ok(scored.ok,scored.error);
   run=scored.run;
 }
 const qualifiers=liveKnockoutQualifiers(run.state);
 const seedingPoints=Object.fromEntries(qualifiers.filter(q=>q.place===1).map(q=>[run.state.pairs[q.pair].id,100-q.pool]));
 const opponents=new Set(),expected=["0:1","1:1","2:1","3:1"];
 for(let i=0;i<16;i++){
   const state={...run.state,pools:{...run.state.pools,seed:"live-"+i}};
   const seeded=checkLiveKnockout(state,"seeded",seedingPoints);
   assert.ok(seeded.draw,seeded.error);
   assert.deepEqual(seeded.draw.receipt.byeRecipients.map(r=>r.slot).sort(),expected);
   assert.deepEqual(seeded.draw.receipt.byeRecipients.map(r=>r.seed),[1,3,4,2]);
   assert.equal(seeded.draw.seedRanks[seeded.draw.seats[0]],1);
   assert.equal(seeded.draw.seedRanks[seeded.draw.seats.at(-1)],2);
   assert.deepEqual(validateBracket(qualifiers,seeded.draw.seats),[]);
   opponents.add(firstOpponents(seeded.draw.seats,qualifierKey(qualifiers[0])).sort().join());
 }
 assert.ok(opponents.size>1);
 assert.equal((await act("lock-knockout",run.revision,{confirmed:true,mode:"seeded"})).status,422);
 assert.equal((await act("lock-knockout",run.revision,{confirmed:true,mode:"seeded",seedingPoints:{...seedingPoints,incorrect:10}})).status,422);
 const preview=checkLiveKnockout(run.state,"seeded",seedingPoints).draw;
 const locked=await act("lock-knockout",run.revision,{confirmed:true,mode:"seeded",seedingPoints});
 assert.ok(locked.ok,locked.error);
 assert.deepEqual(locked.run.state.pools.knockout,preview);
 assert.equal((await act("lock-knockout",locked.run.revision,{confirmed:true,mode:"random"})).status,409);
 const record=JSON.parse(db.prepare("SELECT detail_json FROM wpu_tournament_run_audit WHERE event_id=? AND revision=?").get(event.id,locked.run.revision).detail_json);
 assert.deepEqual(record.receipt,preview.receipt);
 assert.deepEqual(publicRun(locked.run.state,[]).bracket.seedRanks,preview.seedRanks);
 assert.equal(publicRun(locked.run.state,[]).bracket.receipt,undefined);
});

test("court assignment uses open venue court IDs and saves only the reviewed schedule",async t=>{
 const {db,event,division}=await fixture(t,"pools");
 const get=()=>runWorkspace("a1",event.id,division.id);
 const act=(command,revision=getRevision)=>changeRun("a1",event.id,division.id,{...command,revision});
 let getRevision=0;
 db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
 const ids=(await get()).candidates.map(pair=>pair.id);
 getRevision=(await act({action:"check-in",ids})).run.revision;
 let run=(await act({action:"lock"})).run;
 getRevision=run.revision;
 const plan=defaultPlan(run.eventDate);
 plan.courts[0].name="Centre Court";
 plan.courts[1].name="Riverside East";
 const schedule={action:"schedule",date:run.eventDate,start:"09:00",minutes:20,courtIds:["court-1","court-2"]};
 assert.match((await act({...schedule,preview:true})).error,/Save your venue courts/);
 assert.equal((await saveSchedule("a1",event.id,0,{plans:[plan]})).status,"ok");
 run=await get();
 assert.deepEqual(run.venueCourts.map(court=>court.name),["Centre Court","Riverside East"]);
 assert.equal((await act({...schedule,courtIds:["invented"],preview:true})).status,422);
 assert.equal((await act(schedule)).status,409);
 const review=await act({...schedule,preview:true});
 assert.equal(review.ok,true,review.error);
 assert.deepEqual(new Set(review.preview.map(change=>change.after.court)),new Set(["Centre Court","Riverside East"]));
 assert.ok((await get()).state.matches.every(match=>!match.court));
 plan.windows=plan.windows.filter(window=>window.court!=="court-2");
 assert.equal((await saveSchedule("a1",event.id,1,{plans:[plan]})).status,"ok");
 assert.equal((await act({...schedule,confirmed:true,receipt:review.receipt})).status,422);
 const adjusted={...schedule,courtIds:["court-1"]};
 const updated=await act({...adjusted,preview:true});
 const saved=await act({...adjusted,confirmed:true,receipt:updated.receipt});
 assert.equal(saved.ok,true,saved.error);
 assert.ok(saved.run.state.matches.every(match=>match.courtId==="court-1"));
 plan.courts[0].name="Centre Show Court";
 assert.equal((await saveSchedule("a1",event.id,2,{plans:[plan]})).status,"ok");
 assert.ok((await get()).state.matches.every(match=>match.courtId==="court-1"&&match.court==="Centre Show Court"));
});

test("four-pool crossover and manual adjustment validate the same opening bracket",async()=>{
 const {checkLiveKnockout,canAdjustLiveKnockout,reviewLiveKnockoutAdjustment,poolMatches}=await import("../src/lib/tournaments/live-pools.ts");
 const {matchReference,poolEntryLabels}=await import("../src/lib/tournaments/match-reference.ts");
 const groups=[[0,1],[2,3],[4,5],[6,7]];
 const state={pairs:groups.flat().map(i=>({id:"pair-"+i,label:"Pair "+i})),
   pools:{groups,advance:2,seed:"board-test"},
   matches:poolMatches(groups).map(m=>({...m,outcome:{kind:"score",a:11,b:4}}))};
 const fixed=checkLiveKnockout(state,"crossover");
 assert.deepEqual(fixed.draw.seats,["0:1","3:2","1:1","2:2","2:1","1:2","3:1","0:2"]);
 const random=checkLiveKnockout(state).draw;
 const duplicate=[...random.seats];duplicate[0]=duplicate[1];
 assert.match(checkLiveKnockout(state,"random",undefined,duplicate).error,/appear once/);
 const seats=[...random.seats.slice(2,4),...random.seats.slice(0,2),...random.seats.slice(4)];
 const candidate=checkLiveKnockout(state,"random",undefined,seats).draw;
 assert.equal(candidate.receipt.manual,true);
 const locked={...state,pools:{...state.pools,knockout:random}};
 assert.ok(canAdjustLiveKnockout(locked));
 assert.deepEqual(reviewLiveKnockoutAdjustment(locked,seats).draw,candidate);
 assert.equal(canAdjustLiveKnockout({...locked,matches:[...locked.matches,{stage:"knockout",court:"Court 1"}]}),false);
 assert.equal(poolEntryLabels(groups).get(7),"D2");
 assert.equal(matchReference("manshi-cup-2026-6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","abcdef01-0000", "pool-3-1-1"),"MC26-ABCDEF01-D-1-1");
});

test("an organiser can save and audit an opening swap only before knockout bookings",async t=>{
  const {db,event,division}=await fixture(t,"pools",13);
  const {checkLiveKnockout}=await import("../src/lib/tournaments/live-pools.ts");
  db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(event.id);
  const get=()=>runWorkspace("a1",event.id,division.id);
  const act=(action,revision,fields={})=>changeRun("a1",event.id,division.id,{action,revision,...fields});
  let run=(await act("check-in",0,{ids:(await get()).candidates.map(p=>p.id)})).run;
  run=(await act("lock",run.revision,{advance:2,poolCount:4})).run;
  assert.equal(run.state.pools.groups.length,4);
  run=(await act("schedule",run.revision,{start:"09:00",minutes:12,courts:["Court 1","Court 2","Court 3","Court 4"]})).run;
  for(const match of run.state.matches){
    const scored=await act("score",run.revision,{match:match.id,outcome:{kind:"score",a:11,b:4}});
    assert.ok(scored.ok,scored.error);
    run=scored.run;
  }
  const preview=checkLiveKnockout(run.state).draw.seats;
  run=(await act("lock-knockout",run.revision,{confirmed:true})).run;
  const before=run.state.matches.filter(m=>m.stage!=="knockout");
  const seats=[...preview.slice(2,4),...preview.slice(0,2),...preview.slice(4)];
  const saved=await act("adjust-knockout",run.revision,{confirmed:true,seats});
  assert.ok(saved.ok,saved.error);
  assert.deepEqual(saved.run.state.pools.knockout.seats,seats);
  assert.deepEqual(saved.run.state.matches.filter(m=>m.stage!=="knockout"),before);
  const audit=JSON.parse(db.prepare("SELECT detail_json FROM wpu_tournament_run_audit WHERE event_id=? AND revision=?").get(event.id,saved.run.revision).detail_json);
  assert.equal(audit.kind,"knockout-adjustment");
  assert.deepEqual(audit.previous,preview);
  assert.equal((await act("adjust-knockout",run.revision,{confirmed:true,seats:preview})).status,409);
  const scheduled=await act("schedule",saved.run.revision,{stage:"knockout",start:"12:00",minutes:12,courts:["Court 1","Court 2","Court 3","Court 4"]});
  assert.ok(scheduled.ok,scheduled.error);
  const rejected=await act("adjust-knockout",scheduled.run.revision,{confirmed:true,seats:preview});
  assert.match(rejected.error,/before scheduling or starting knockout matches/);
});
