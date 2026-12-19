import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { newDivision } from "../src/lib/events/competition.ts";
import {nextScoreBooking} from "../src/lib/tournaments/rapid-score-queue.ts";
import { emptyDraft } from "../src/lib/events/model.ts";
import { clubRules,newFixture,suggestLineup } from "../src/lib/team-events/fixture.ts";

const defaultNames=["Manshi","Summit","River","Hive","Metro","Horizon"];
const api="/api/event-studio/private-team";
export async function verifyPrivateTeam({request,signIn,organiser,organisation,query,reopen,shared=false,clockControl,base,tournamentDay=false,enableTestEvent}){
  if(process.env.WPU_QA_TEAM_SCALE==="1"){
    assert.ok(tournamentDay&&shared&&process.env.WPU_QA_NATIVE_D1==="1");
    const {verifyTeamScale}=await import("./team-scale-http.mjs");
    return verifyTeamScale({request,signIn,organiser,organisation,query,reopen,clockControl,base,enableTestEvent});
  }
  const gateB=tournamentDay&&process.env.WPU_QA_GATE_B==="1";
  const names=tournamentDay?["Harbour","Summit","River","Hive","Metro","Horizon"]:defaultNames;
  const [firstTeam]=names;
  const date=new Date(Date.now()+86400000*(shared?2:14)).toISOString().slice(0,10);
  const singles={...newDivision("singles",randomUUID(),[]),name:"Shared Singles",format:"round-robin",capacity:8};
  const doubles={...newDivision("doubles",randomUUID(),[]),name:"Shared Doubles",format:"round-robin",capacity:gateB?3:8};
  const courtSeed=process.env.WPU_QA_HARBOUR_COURT_SEED==="1";
  const phase1=process.env.WPU_QA_TEAM_PHASE1==="1";
  const captainBrowser=process.env.WPU_QA_TEAM_CAPTAIN_BROWSER==="1";
  const teamDivision={...newDivision("team",randomUUID(),[]),name:"Test Teams",format:"pools",capacity:6};
  const rosterDivision={...newDivision("singles",randomUUID(),[singles,doubles,teamDivision]),name:"Organiser roster QA",format:"round-robin",capacity:8};
  const {data:{event}}=await request("/api/event-studio",{cookie:organiser,
    body:{action:"create",organisation,draft:{...emptyDraft(),title:tournamentDay?(courtSeed?"[WPU TEST] Harbour Seed QA":"Harbour Tournament Day QA"):"Private Teams QA",date,timezone:"UTC",venue:"Sandbox Courts",divisions:shared?[singles,doubles,...(tournamentDay?[teamDivision]:[]),...(gateB?[rosterDivision]:[])]:(phase1||captainBrowser)?[teamDivision]:[]}},status:201});
  if(process.env.WPU_QA_TEAM_SETUP_BROWSER==="1"){
    const division={...newDivision("team",randomUUID(),[]),name:"Club Teams",format:"pools",capacity:6};
    const {data:{event:setup}}=await request("/api/event-studio",{cookie:organiser,status:201,
      body:{action:"create",organisation,draft:{...emptyDraft(),title:"Team Setup Browser Test",date,timezone:"UTC",venue:"Sandbox Courts",divisions:[division]}}});
    const {verifyPrivateTeamSetupBrowser}=await import("./private-team-setup-browser.mjs");
    await verifyPrivateTeamSetupBrowser(base,setup.id,organiser);
    assert.equal((await query("SELECT published_revision FROM wpu_studio_events WHERE id=?",setup.id))[0].published_revision,null);
    return;
  }
  const id=event.id;
  if(tournamentDay){
    enableTestEvent(id);
    const {data:{event:other}}=await request("/api/event-studio",{cookie:organiser,status:201,
      body:{action:"create",organisation,draft:{...emptyDraft(),title:"Unrelated control draft",date,timezone:"UTC",venue:"Sandbox Courts"}}});
    await request(api+"?event="+other.id,{cookie:organiser,status:404});
    await request(api,{cookie:organiser,status:404,body:{action:"create",event:other.id,revision:0}});
    assert.equal((await query("SELECT COUNT(*) AS n FROM wpu_private_team_editions WHERE event_id=?",other.id))[0].n,0);
  }
  if(phase1){
    const {verifyTeamPhase1}=await import("./private-team-phase1-http.mjs");
    return verifyTeamPhase1({request,signIn,organiser,query,reopen,clockControl,base},id);
  }
  if(courtSeed){
    const {verifyHarbourCourtSeed}=await import("./harbour-court-seed-http.mjs");
    return verifyHarbourCourtSeed({event,request,signIn,organiser,query});
  }
  let revision=0, run;
  async function cmd(action,focus={},cookie=organiser,status=200){
    if(shared&&action==="start"&&status===200&&!(focus.fixture==="A1"&&focus.match==="m1"))clockControl.advance(16);
    const {data}=await request(api,{cookie,status,body:{action,event:id,revision,...focus}});
    if(status===200){({revision,run}=data);}
    return data;
  }
  const get=(cookie,status=200)=>request(api+"?event="+id,{cookie,status});
  const getRun=async()=>({data:{revision,run}}=await get(organiser));
  const team=(name)=>run.teams.find(t=>t.name===name);
  const fixture=(id)=>run.fixtures.find(f=>f.id===id);
  const outcome=(a,b)=>({kind:"score",a,b});
  if(process.env.WPU_QA_TEAM_FIELD_HTTP==="1"){
    const field=["Test Pines","Test Lake","Test Hill","Test Dock","Test Ridge"],rules=clubRules();
    await cmd("create",{format:"single-elimination",teamNames:["Duplicate","duplicate"],rules},organiser,422);
    await cmd("create",{format:"single-elimination",teamNames:field,rules,thirdPlace:true});
    assert.equal(run.thirdPlace,true);
    const captains=new Map();
    for(const [i,name] of field.entries()){
      const {invite}=await cmd("invite",{team:name});
      for(let j=0;j<3;j++){
        const alias="field-test-"+i+"-"+j,auth=(await signIn(alias,name+" Player "+(j+1),i*3+j+30)).cookie;
        await query("UPDATE wpu_persons SET birth_date='1985-01-10' WHERE id=(SELECT a.person_id FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?)",alias+"@solo.wpu.test");
        await cmd("join",{team:name,invite},auth);
        if(j===0)captains.set(name,auth);
      }
      await getRun();
      await cmd("captain",{team:name,player:team(name).members[0].id});
      await cmd("check-in",{team:name});
    }
    const order=[field[4],...field.slice(0,4)];
    await cmd("configure",{teamNames:order,rules});
    assert.deepEqual(run.teams.map(t=>t.name),order);
    assert.equal(run.thirdPlace,true);
    await cmd("lock-registration");
    assert.deepEqual(run.fixtures.map(f=>f.teams),[[order[3],order[4]]]);
    assert.ok(run.bracket.flatMap(n=>n.sides).filter(side=>side.source?.includes("Bye")).length===3);
    await reopen();
    await getRun();
    assert.equal(run.thirdPlace,true);
    assert.equal(run.fixtures.some(f=>f.placement==="third-place"),false);
    for(const stage of ["quarter","semi","final"]){
      for(const f of run.fixtures.filter(f=>f.stage===stage)){
        const sides=Object.fromEntries(f.teams.map((name,i)=>[i?"b":"a",{name,players:team(name).members.filter(p=>!p.reserve)}]));
        const state=newFixture(rules,sides);
        for(const side of ["a","b"])await cmd("submit-lineup",{fixture:f.id,lineup:suggestLineup(state,side)},captains.get(sides[side].name));
        await cmd("lock-lineups",{fixture:f.id});
        await cmd("schedule",{fixture:f.id});
        for(const slot of f.slots){
          await cmd("start",{fixture:f.id,match:slot.id});
          await cmd("score",{fixture:f.id,match:slot.id,outcome:outcome(11,5)});
        }
        await cmd("verify",{fixture:f.id});
        if(stage==="final"&&!f.placement)assert.equal(run.champion,undefined);
      }
      if(stage!=="final")await cmd("advance");
    }
    assert.equal(run.champion,order[0]);
    assert.equal(run.fixtures.length,5);
    const bronze=run.fixtures.find(f=>f.placement==="third-place");
    const losers=run.fixtures.filter(f=>f.stage==="semi").map(f=>f.teams.find(name=>name!==f.winner));
    assert.deepEqual(bronze.teams,losers);
    assert.equal(bronze.verified,true);
    assert.equal(bronze.winner,losers[0]);
    await reopen();
    await getRun();
    assert.equal(fixture(bronze.id).winner,losers[0]);
    assert.equal((await query("SELECT published_revision FROM wpu_studio_events WHERE id=?",id))[0].published_revision,null);
    console.log("Saved five-team field: seeding, 15 Passport registrations, storage reopen, verified final and bronze playoff passed.");
    return;
  }
  const outsider=(await signIn("team-outsider","Test Outsider",100)).cookie;
  await get(undefined,401);
  await get(outsider,404);
  await cmd("create",{},outsider,404);
  await cmd("create",tournamentDay?{teamNames:["River","Hive","Metro",firstTeam,"Summit","Horizon"]}:{});
  await cmd("stream",{court:1,url:"https://www.youtube.com/watch?v=example"});
  const rev=revision;
  const competing=await Promise.allSettled(["https://www.twitch.tv/example","https://vimeo.com/123"].map(url=>
    request(api,{cookie:organiser,body:{action:"stream",event:id,revision:rev,court:2,url}})));
  assert.equal(competing.filter(result=>result.status==="fulfilled").length,1);
  assert.match(competing.find(result=>result.status==="rejected").reason.message,/409 !== 200/);
  await getRun();
  await cmd("stream",{court:3,url:"javascript:alert(1)"},organiser,422);
  const stale=revision;
  await cmd("stream",{court:2,url:null});
  await cmd("stream",{court:3,url:"https://vimeo.com/123",revision:stale},organiser,409);
  await get(outsider,404);
  await cmd("join",{team:firstTeam,invite:"0".repeat(48)},outsider,404);

  // Make the role handoffs using real, signed-in test Passport sessions.
  const captains={},memberCookies=new Map();
  let member, reserve;
  for(const [n,name] of names.entries()){
    const {invite}=await cmd("invite",{team:name});
    assert.match(invite,/^[0-9a-f]{48}$/);
    assert.ok(!JSON.stringify(run).includes(invite));
    for(let i=0;i<6;i++){
      const alias="team-player-"+n+"-"+i;
      const auth=(await signIn(alias,name+" Player"+(i+1),30+n*8+i)).cookie;
      if(i===0&&n===0)await cmd("join",{team:name,invite},auth,422);
      await query("UPDATE wpu_persons SET birth_date='1985-01-10' WHERE id=(SELECT a.person_id FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?)",alias+"@solo.wpu.test");
      if(i===0&&n===0&&(gateB||process.env.WPU_QA_TEAM_CAPTAIN_BROWSER==="1")){
        const {verifyCaptainBrowser}=await import("./private-team-setup-browser.mjs");
        await verifyCaptainBrowser(base,id,auth,invite,undefined,undefined,undefined,firstTeam);
        ({data:{revision,run}}=await get(auth));
      }else await cmd("join",{team:name,invite},auth);
      assert.equal(run.streams,undefined);
      assert.equal(run.courtBoard,undefined);
      memberCookies.set(run.teams.find(t=>t.name===name).members.at(-1).id,auth);
      if(i===0)captains[name]=auth;
      if(i===1&&n===0)member=auth;
      if(i===0&&n===0)await cmd("join",{team:name,invite},auth,409);
    }
    await getRun();
    await cmd("captain",{team:name,player:team(name).members[0].id});
    if(tournamentDay&&n===0){
      const alias="harbour-reserve", person="Taylor Testreserve";
      await signIn(alias,person,118);
      await query("UPDATE wpu_persons SET birth_date='1985-01-10' WHERE id=(SELECT a.person_id FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?)",alias+"@solo.wpu.test");
      const {data:{players}}=await request(api+"?"+new URLSearchParams({event:id,view:"passport-search",q:person}),{cookie:organiser});
      assert.equal(players.length,1);
      assert.equal(players[0].name,person);
      await cmd("add-roster-player",{team:name,passportCode:players[0].code});
      reserve=team(name).members.find(p=>p.name===person).id;
      await cmd("set-reserve",{team:name,player:reserve,reserve:true});
    }
    if(tournamentDay&&n===1){
      await cmd("add-roster-player",{team:name,player:{firstName:"Jamie",lastName:"Testreserve",gender:"female",birthDate:"1986-02-01"}});
      const manual=team(name).members.find(p=>p.manual);
      assert.ok(manual);
      await cmd("set-reserve",{team:name,player:manual.id,reserve:true});
    }
    await cmd("check-in",{team:name});
  }
  assert.equal(run.teams.reduce((sum,t)=>sum+t.registered,0),tournamentDay?38:36);
  const captainRead=(await get(captains[firstTeam])).data.run;
  assert.equal(captainRead.teams.find(t=>t.name==="Summit").members,undefined);
  assert.equal(captainRead.teams.find(t=>t.name===firstTeam).members[0].captain,true);
  await cmd("lock-registration",{},member,403);
  await cmd("lock-registration");
  await cmd("advance",{},organiser,409);
  const sidesFor=(f)=>Object.fromEntries(f.teams.map((name,i)=>[i?"b":"a",{name,players:team(name).members.filter(p=>!p.reserve)}]));
  function getLineups(f){
    const state=newFixture(undefined,sidesFor(f));
    return {a:suggestLineup(state,"a"),b:suggestLineup(state,"b")};
  }
  const runs=new Map();
  const livePath="/api/event-studio/run";
  const liveBody=(d,action,extra)=>({event:id,division:d.id,entrantKind:d===singles?"singles":"doubles",action,...extra});
  async function live(d,action,extra={},status=200){
    const {data}=await request(livePath,{cookie:organiser,status,body:liveBody(d,action,{revision:runs.get(d.id).revision,...extra})});
    if(data.run)runs.set(d.id,data.run);
    return data;
  }
  async function setUpLive(sharedMember){
    const {data:{event:published}}=await request("/api/event-studio",{cookie:organiser,
      body:{action:"publish",id,revision:event.revision}});
    const settings={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:"organiser@solo.wpu.test",terms:"Synthetic test entries."};
    for(const d of [singles,doubles]){
      const meta={event:id,division:d.id};
      const {data}=await request("/api/event-studio/entries",{cookie:organiser,body:{...meta,action:"save-setup",
        setupRevision:0,eventRevision:published.revision,settings}});
      await request("/api/event-studio/entries",{cookie:organiser,body:{...meta,action:"open",setupRevision:data.setup.revision}});
      const entry=(cookie,action,extra)=>request("/api/events/entries",{cookie,body:{event:event.slug,division:d.id,action,...extra}});
      const people=[];
      for(let i=0;i<(d===singles?2:6);i++){
        const alias="court-"+(d===singles?"single":"double")+"-"+i;
        const {cookie}=await signIn(alias,"Court Entrant"+i,90+i);
        await entry(cookie,"birthDate",{birthDate:"1985-01-01"});
        people.push(cookie);
      }
      if(d===singles)people.unshift(sharedMember);
      const pairEntries=[];
      let sharedId;
      for(let i=0;i<people.length;i+=d===singles?1:2){
        const {data:{entry:result}}=await entry(people[i],"enter");
        if(d===doubles){
          const {data:{entry:confirmed}}=await entry(people[i+1],"accept",{invite:result.invite});
          assert.equal(confirmed.status,"confirmed");
          pairEntries.push(result.id);
        }
        if(d===singles&&i===0)sharedId=result.id;
      }
      if(gateB&&d===doubles){
        const {verifyGateBWaitlist}=await import("./gate-b-handoff.mjs");
        await verifyGateBWaitlist({request,signIn,base,event,doubles,entry,withdraw:{cookie:people[4],id:pairEntries[2]}});
      }
      const {data:{run:current}}=await request(livePath+"?"+new URLSearchParams(liveBody(d,"",{})),{cookie:organiser});
      runs.set(d.id,current);
      await live(d,"check-in",{ids:current.candidates.map(c=>c.id)});
      await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",id,d.id);
      await live(d,"lock");
      const options=d===singles?{start:"09:00",courts:["Court 1"]}:{start:"09:00",courts:["Court 4"]};
      await live(d,"schedule",{...options,minutes:10});
      if(d===singles){
        const state=runs.get(d.id).state;
        const i=state.pairs.findIndex(p=>p.id===sharedId);
        assert.ok(i>=0);
        sharedSingleMatch=state.matches.find(m=>m.a===i||m.b===i).id;
      }
    }
  }
  let sharedSingleMatch, sharedEntrant;
  const clock=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  async function verifySharing(picks){
    sharedEntrant=memberCookies.get(picks.a.m1[0]);
    await setUpLive(sharedEntrant);
    const desk=livePath+"?"+new URLSearchParams({event:id,view:"desk"});
    const board=livePath+"?"+new URLSearchParams({event:id,view:"courts"});
    const {data:{divisions}}=await request(desk,{cookie:organiser});
    assert.deepEqual(divisions.map(d=>[d.id,d.entrantKind]),[[doubles.id,"doubles"],[singles.id,"singles"]]);
    const {data:{slots}}=await request(board,{cookie:organiser});
    assert.equal(slots.length,6);
    assert.ok(slots.every(s=>s.day===date&&s.state==="Upcoming"&&s.title.includes(" vs ")));
    assert.deepEqual(new Set(slots.map(s=>s.division)),new Set([singles.id,doubles.id]));
    await request(board,{cookie:outsider,status:404});
    await request(desk,{status:401});
    if(process.env.WPU_QA_LIVE_DESK_BROWSER==="1"){
      const {verifyLiveDesk}=await import("./live-desk-browser.mjs");
      await verifyLiveDesk({cookie:organiser});
    }
    await getRun();
    assert.match((await cmd("schedule",{fixture:"A1"},organiser,422)).error,/already booked/);
    await cmd("schedule",{fixture:"A1",day:0,start:630});
    const first=fixture("A1").courts.m1;
    if(tournamentDay){
      const assigned=fixture("A1").courts;
      const outgoing=picks.a.m1[1];
      const replacement={fixture:"A1",match:"m1",outPlayer:outgoing,reserve,reason:"Fictional late withdrawal"};
      await cmd("request-substitution",replacement,captains[firstTeam]);
      assert.deepEqual(fixture("A1").lineups.a.m1,picks.a.m1);
      assert.match((await cmd("start",{fixture:"A1",match:"m1"},organiser,409)).error,/pending substitution/);
      await cmd("review-substitution",{fixture:"A1",match:"m1",side:"a",approve:true,note:"Reserve eligibility checked"});
      assert.deepEqual(fixture("A1").lineups.a.m1,[picks.a.m1[0],reserve]);
      assert.deepEqual(fixture("A1").courts,assigned);
      const schedule=livePath+"?"+new URLSearchParams({event:id,view:"schedule"});
      const {data:{matches}}=await request(schedule,{cookie:organiser});
      assert.deepEqual(new Set(matches.map(m=>m.division)),new Set([singles.id,doubles.id,teamDivision.id]));
      const teamMatch=matches.find(m=>m.team?.fixture==="A1"&&m.team.match==="m1");
      assert.equal(teamMatch.court,"Court "+first.court);
      assert.equal(teamMatch.time,clock(first.start));
      assert.equal(teamMatch.movable,false);
      assert.equal(teamMatch.team.canDelay,true);
      assert.ok(!JSON.stringify(matches).includes("Taylor Testreserve"));
      await request(schedule,{cookie:outsider,status:404});
      if(process.env.WPU_QA_HARBOUR_STUDIO_BROWSER==="1"){
        const {verifyHarbourStudio}=await import("./harbour-studio-browser.mjs");
        await verifyHarbourStudio({cookie:organiser,base,event:id,team:teamDivision,singles,doubles,first,teams:fixture("A1").teams});
        await getRun();
      }
    }
    const start=runs.get(singles.id).state.matches[0];
    const active=runs.get(singles.id).state.matches.find(m=>m.id===sharedSingleMatch&&m.court==="Court "+first.court);
    assert.ok(active,"A team court is shared by the singles division.");
    const double=runs.get(doubles.id).state.matches[0];
    const move={match:double.id,court:"Court "+first.court,time:clock(first.start),shiftLater:false};
    assert.match((await live(doubles,"match-court",{...move,preview:true},422)).error,/already booked/);
    assert.match((await live(doubles,"match-court",{...move,confirmed:true},422)).error,/already booked/);
    assert.match((await live(singles,"match-court",{match:sharedSingleMatch,court:"Court 6",time:clock(first.start-10),
      shiftLater:false,confirmed:true},422)).error,/rest/);
    await cmd("stream",{court:first.court,url:"https://youtu.be/first"});
    const target=first.court===3?2:3;
    await cmd("stream",{court:target,url:"https://vimeo.com/314"});
    const slot=()=>run.courtBoard.find(s=>s.division==="teams"&&s.id==="A1/m1");
    assert.equal(slot().stream.provider,"YouTube");
    assert.equal(run.courtBoard.find(s=>s.id===start.id&&s.division===singles.id).stream?.provider,"YouTube");
    assert.ok(run.courtBoard.some(s=>s.division===doubles.id));
    const latest=Math.max(...Object.values(fixture("A1").courts).map(s=>s.start+s.minutes))+15;
    await cmd("move-match",{fixture:"A1",match:"m1",court:target,day:0,start:latest});
    assert.equal(slot().court,"Court "+target);
    assert.equal(slot().stream.provider,"Vimeo");
    await cmd("move-match",{fixture:"A1",match:"m1",court:first.court,day:first.day,start:first.start});
    assert.equal(slot().stream.provider,"YouTube");
    // Two writers race for the same free slot. Regardless of read order, only one can commit.
    const claims=await Promise.allSettled([
      cmd("move-match",{fixture:"A1",match:"m1",court:target,day:0,start:latest}),
      live(doubles,"match-court",{match:double.id,court:"Court "+target,time:clock(latest),shiftLater:false,confirmed:true}),
    ]);
    assert.equal(claims.filter(c=>c.status==="fulfilled").length,1);
    assert.match(claims.find(c=>c.status==="rejected").reason.message,/409|422/);
    if(claims[0].status==="fulfilled"){
      await cmd("move-match",{fixture:"A1",match:"m1",court:first.court,day:first.day,start:first.start});
    }else{
      await live(doubles,"match-court",{match:double.id,court:double.court,time:double.time,shiftLater:false,confirmed:true});
    }
    await cmd("stream",{court:target,url:null});
    const at=n=>date+"T"+clock(n)+":00.000Z";
    clockControl.set(at(first.start-10));
    await live(singles,"start-match",{match:active.id});
    clockControl.set(at(first.start));
    assert.match((await cmd("start",{fixture:"A1",match:"m1"},organiser,422)).error,/match in play/);
    clockControl.set(at(first.start+5));
    if(tournamentDay&&process.env.WPU_QA_HARBOUR_STUDIO_BROWSER==="1"){
      const {verifyIndividualRapidScoring}=await import("./harbour-studio-browser.mjs");
      const schedule=livePath+"?"+new URLSearchParams({event:id,view:"schedule"});
      const {data:{matches}}=await request(schedule,{cookie:organiser});
      const source=matches.find(m=>m.division===singles.id&&m.match===active.id);
      const next=nextScoreBooking(source,matches);
      assert.ok(next,"Isolated singles fixture has a scheduled next booking");
      await verifyIndividualRapidScoring({base,cookie:organiser,event:id,source,next});
      const {data:{run:scored}}=await request(livePath+"?"+new URLSearchParams(liveBody(singles,"",{})),{cookie:organiser});
      runs.set(singles.id,scored);
      const {data:{matches:after}}=await request(schedule,{cookie:organiser});
      assert.equal(after.find(m=>m.id===next.id).state,next.state);
    }else await live(singles,"score",{match:active.id,outcome:outcome(11,8)});
    assert.equal(runs.get(singles.id).state.matches.find(m=>m.id===active.id).finishedAt,at(first.start+5));
    assert.match((await cmd("start",{fixture:"A1",match:"m1"},organiser,422)).error,/needs more rest/);
    assert.match((await cmd("shift-court",{fixture:"A1",match:"m1",delay:5,preview:true},organiser,409)).error,/rest|conflict/);
    const shift={fixture:"A1",match:"m1",delay:120};
    const preview=async()=>{
      const {data}=await request(api,{cookie:organiser,body:{action:"shift-court",event:id,revision,...shift,preview:true}});
      assert.equal(data.revision,revision);
      return data.preview;
    };
    const original=await preview();
    assert.ok(original.changes.length>0);
    assert.equal(original.changes[0].before,first.start);
    assert.equal(original.changes[0].after,first.start+120);
    await getRun();
    assert.equal(slot().start,first.start,"A preview does not save moves.");
    await live(singles,"score",{match:active.id,outcome:outcome(11,9),reason:"Correct the losing score"});
    assert.equal(runs.get(singles.id).state.matches.find(m=>m.id===active.id).finishedAt,at(first.start+5));
    await cmd("shift-court",{...shift,confirmed:true,receipt:original.receipt},organiser,409);
    const fresh=await preview();
    await cmd("shift-court",{...shift,confirmed:true,receipt:fresh.receipt});
    assert.equal(slot().start,first.start+120);
    assert.equal(slot().stream.provider,"YouTube");
    clockControl.set(at(first.start+20));
    if(tournamentDay&&process.env.WPU_QA_HARBOUR_STUDIO_BROWSER==="1"){
      const {verifyTeamCourtScoring}=await import("./harbour-studio-browser.mjs");
      // Isolated QA: place this line after earlier bookings, followed by an
      // ordinary doubles match. This makes the cross-division handoff deterministic.
      const schedule=livePath+"?"+new URLSearchParams({event:id,view:"schedule"});
      const {data:{matches}}=await request(schedule,{cookie:organiser});
      const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
      const end=Math.max(...matches.filter(m=>m.day===date&&m.time).map(m=>minutes(m.time)+m.minutes));
      const tail=end+20;
      await cmd("move-match",{fixture:"A1",match:"m1",court:first.court,day:first.day,start:tail});
      const teamBooking=fixture("A1").courts.m1;
      const nextTime=clock(teamBooking.start+teamBooking.minutes+15);
      await live(doubles,"match-court",{match:double.id,court:"Court "+first.court,time:nextTime,shiftLater:false,confirmed:true});
      const {data:{matches:queued}}=await request(schedule,{cookie:organiser});
      const next=queued.find(m=>m.division===doubles.id&&m.match===double.id);
      assert.ok(next?.scoreQueueReady);
      await verifyTeamCourtScoring({cookie:organiser,base,event:id,team:teamDivision,first:teamBooking,teams:fixture("A1").teams,next,
        beforeScore:async()=>{await getRun();assert.ok(fixture("A1").started.includes("m1"));await cmd("shift-court",{...shift,preview:true},organiser,409);}});
      await getRun();
      assert.deepEqual(fixture("A1").scores.m1,outcome(11,8));
      const {data:{matches:after}}=await request(schedule,{cookie:organiser});
      assert.equal(after.find(m=>m.id===next.id).state,"Upcoming","Handoff alone must not start or score the next match");
      await live(doubles,"match-court",{match:double.id,court:double.court,time:double.time,shiftLater:false,confirmed:true});
    }else {
      await cmd("start",{fixture:"A1",match:"m1"});
      await cmd("shift-court",{...shift,preview:true},organiser,409);
      await cmd("score",{fixture:"A1",match:"m1",outcome:outcome(11,8)});
    }

    assert.equal((await get(captains[firstTeam])).data.run.courtBoard,undefined);
  }
  async function setup(fId){
    await getRun();
    const f=fixture(fId), [a,b]=f.teams, picks=getLineups(f);
    assert.ok(picks.a&&picks.b);
    if(fId==="A1"){
      await cmd("submit-lineup",{fixture:fId,lineup:picks.a},member,403);
      await cmd("submit-lineup",{fixture:fId,lineup:picks.a},captains.River,403);
      await cmd("submit-lineup",{fixture:fId,lineup:{...picks.a,m1:picks.b.m1}},captains[a],422);
    }
    if(tournamentDay&&fId==="A1"){
      const now=new Date().getTime(),deadline=new Date(now+2*60000).toISOString();
      await cmd("set-lineup-deadline",{fixture:fId,deadline});
      await cmd("submit-lineup",{fixture:fId,lineup:picks.a},captains[a]);
      assert.equal((await get(captains[b])).data.run.fixtures.find(f=>f.id===fId).lineups,undefined);
      clockControl.set(deadline);
      const late=await cmd("submit-lineup",{fixture:fId,lineup:picks.b},captains[b],409);
      assert.match(late.error,/deadline has passed/);
      await cmd("set-lineup-deadline",{fixture:fId,deadline:null});
    }else if(fId==="A1"&&process.env.WPU_QA_TEAM_CAPTAIN_BROWSER==="1"){
      const {verifyCaptainBrowser}=await import("./private-team-setup-browser.mjs");
      await verifyCaptainBrowser(base,id,captains[a],undefined,fixture(fId),picks.a,team(a).members);
      await getRun();
    }else await cmd("submit-lineup",{fixture:fId,lineup:picks.a},captains[a]);
    if(fId==="A1"){
      const theirRun=(await get(captains[b])).data.run;
      assert.equal(theirRun.fixtures.find(f=>f.id===fId).lineups,undefined);
    }
    if(gateB&&fId==="A1"){
      const {verifyCaptainBrowser}=await import("./private-team-setup-browser.mjs");
      await verifyCaptainBrowser(base,id,captains[b],undefined,{...fixture(fId),teams:[b,a]},picks.b,team(b).members);
      await getRun();
    }else await cmd("submit-lineup",{fixture:fId,lineup:picks.b},captains[b]);
    if(fId==="A1"&&captainBrowser){
      const {verifyOrganiserTeamDesk}=await import("./private-team-setup-browser.mjs");
      await verifyOrganiserTeamDesk(base,id,organiser,fixture(fId),[[11,8],[8,11],[11,8],[8,11],[11,8]]);
      await getRun();
      return picks;
    }
    await cmd("lock-lineups",{fixture:fId});
    if(shared&&fId==="A1")await verifySharing(picks);
    else await cmd("schedule",{fixture:fId});
    return picks;
  }
  async function play(fId,scores){
    for(let i=0;i<scores.length;i++){
      const match="m"+(i+1);
      if(shared&&fId==="A1"&&match==="m1")continue;
      await cmd("start",{fixture:fId,match});
      await cmd("score",{fixture:fId,match,outcome:outcome(...scores[i])});
    }
    await cmd("verify",{fixture:fId});
  }
  if(gateB){
    const {cookie:officialCookie}=await signIn("gateb-scorer","Volunteer Test Scorer",157);
    await signIn("gateb-roster","Selected Test Player",156);
    await setup("A1");
    const {verifyGateBHandoff}=await import("./gate-b-handoff.mjs");
    await verifyGateBHandoff({request,officialCookie,organiser,outsider,query,base,event,doubles,rosterDivision,live,runs});
    return;
  }
  for(const f of run.fixtures)await setup(f.id);
  const windows=run.fixtures.flatMap(f=>Object.values(f.courts).map(s=>({court:s.court,from:s.start+s.day*1440,to:s.start+s.day*1440+s.minutes})));
  for(let i=0;i<windows.length;i++)for(const b of windows.slice(i+1)){
    const a=windows[i];assert.ok(a.court!==b.court||a.to<=b.from||b.to<=a.from);
  }
  const fixtures=run.fixtures.flatMap(f=>Object.entries(f.courts).map(([id,s])=>({
    from:s.start+s.day*1440,to:s.start+s.day*1440+s.minutes,players:[...f.lineups.a[id],...f.lineups.b[id]],
  })));
  for(let i=0;i<fixtures.length;i++)for(const b of fixtures.slice(i+1)){
    const a=fixtures[i];
    if(a.players.some(p=>b.players.includes(p)))assert.ok(a.to+15<=b.from||b.to+15<=a.from);
  }
  const standard=[[11,8],[8,11],[11,8],[8,11],[11,8]];
  for(const f of run.fixtures)if(!f.verified){
    const scores=f.id==="A3"?[[11,9],[0,11],[11,9],[0,11],[11,9]]:standard;
    // The generic seeded draw assigns the same pool pairings to different sides.
    await play(f.id,tournamentDay&&["A2","A3"].includes(f.id)?scores.map(([a,b])=>[b,a]):scores);
  }
  assert.deepEqual(run.standings.A.map(x=>[x.team,x.points]),[[firstTeam,6],["Summit",3],["River",0]]);
  await cmd("advance");
  assert.deepEqual(fixture("S1").teams,[firstTeam,"Metro"]);
  await setup("S2");
  const s2Courts=fixture("S2").courts;
  const savedRevision=revision;
  await reopen();
  await getRun();
  assert.equal(revision,savedRevision);
  assert.equal(run.streams[1].provider,"YouTube");

  if(captainBrowser){
    const {verifyTeamCorrectionBrowser}=await import("./private-team-setup-browser.mjs");
    await verifyTeamCorrectionBrowser(base,id,organiser);
    await getRun();
  }else{
    await cmd("correct-score",{fixture:"A3",match:"m1",outcome:tournamentDay?outcome(11,0):outcome(0,11),reason:"Checked scorecard"});
    assert.equal(run.pending.changesDraw,true);
    assert.deepEqual(run.pending.previousDraw,[firstTeam+" vs Metro","Hive vs Summit"]);
    assert.deepEqual(run.pending.proposedDraw,["River vs Metro","Hive vs Summit"]);
    assert.deepEqual(fixture("S1").teams,[firstTeam,"Metro"]);
    await cmd("resolve-correction",{accept:true,note:"Confirmed before kickoff"});
  }
  assert.equal(run.lastCorrection.decision,"accepted");
  assert.deepEqual(run.standings.A.slice(0,2).map(row=>row.team),["River","Summit"]);
  assert.deepEqual(fixture("S1").teams,["River","Metro"]);
  assert.deepEqual(fixture("S2").courts,s2Courts);
  await setup("S1");
  await cmd("start",{fixture:"S1",match:"m1"});
  await cmd("correct-score",{fixture:"A3",match:"m1",outcome:tournamentDay?outcome(9,11):outcome(11,9),reason:"Test downstream lock"});
  assert.equal(run.pending.blocked,true);
  await cmd("resolve-correction",{accept:true,note:"Too late"},organiser,409);
  await cmd("resolve-correction",{accept:false,note:"Keep started draw"});
  await cmd("score",{fixture:"S1",match:"m1",outcome:outcome(...standard[0])});
  for(let i=1;i<5;i++){
    const match="m"+(i+1);
    await cmd("start",{fixture:"S1",match});
    await cmd("score",{fixture:"S1",match,outcome:outcome(...standard[i])});
  }
  await cmd("verify",{fixture:"S1"});
  await play("S2",standard);
  await cmd("advance");
  assert.deepEqual(fixture("F1").teams,["River","Hive"]);
  await setup("F1");
  await play("F1",standard);
  assert.equal(run.champion,"River");
  assert.equal(run.fixtures.filter(f=>f.verified).length,9);
  await reopen();
  await getRun();
  assert.equal(run.champion,"River");
  assert.equal((await query("SELECT COUNT(*) AS n FROM wpu_private_team_editions WHERE event_id=?",id))[0].n,revision);
  await assert.rejects(()=>query("DELETE FROM wpu_private_team_editions WHERE event_id=?",id),/append-only/);
  if(!shared)assert.equal((await query("SELECT published_revision FROM wpu_studio_events WHERE id=?",id))[0].published_revision,null);
  assert.equal((await query("SELECT COUNT(*) AS n FROM wpu_event_registration WHERE event_id=?",id))[0].n,shared?2:0);
  await get(outsider,404);
  await request("/events/"+event.slug,{status:shared?200:404});
  if(tournamentDay){
    const {verifyTournamentDayCloseout}=await import("./tournament-day-closeout-http.mjs");
    await verifyTournamentDayCloseout({request,live,runs,organiser,outsider,event,teamDivision,divisions:[singles,doubles],query,base,
      cmd,getRun,fixture,publishedChampion:run.champion,sharedEntrant});
  }
  if(shared)console.log("Shared court HTTP acceptance passed, including live overrun, actual player rest, and stale and confirmed delay previews.");
  console.log("Private six-team HTTP acceptance passed, including Passport registrations, D1-shaped storage reopen, draw-changing correction and verified final.");
}
