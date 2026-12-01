import assert from "node:assert/strict";
import { emptyDraft } from "../src/lib/events/model.ts";
import { newFixture,suggestLineup } from "../src/lib/team-events/fixture.ts";

const names=["Manshi","Summit","River","Hive","Metro","Horizon"];
const api="/api/event-studio/private-team";
export async function verifyPrivateTeam({request,signIn,organiser,organisation,database,reopen}){
  const date=new Date(Date.now()+86400000*14).toISOString().slice(0,10);
  const {data:{event}}=await request("/api/event-studio",{cookie:organiser,
    body:{action:"create",organisation,draft:{...emptyDraft(),title:"Private Teams QA",date,timezone:"UTC",venue:"Sandbox Courts"}},status:201});
  const id=event.id;
  let revision=0, run;
  async function cmd(action,focus={},cookie=organiser,status=200){
    const {data}=await request(api,{cookie,status,body:{action,event:id,revision,...focus}});
    if(status===200){({revision,run}=data);}
    return data;
  }
  const get=(cookie,status=200)=>request(api+"?event="+id,{cookie,status});
  const getRun=async()=>({data:{revision,run}}=await get(organiser));
  const team=(name)=>run.teams.find(t=>t.name===name);
  const fixture=(id)=>run.fixtures.find(f=>f.id===id);
  const outcome=(a,b)=>({kind:"score",a,b});
  const outsider=(await signIn("team-outsider","Test Outsider",100)).cookie;
  await get(undefined,401);
  await get(outsider,404);
  await cmd("create",{},outsider,404);
  await cmd("create");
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
  await cmd("join",{team:"Manshi",invite:"0".repeat(48)},outsider,404);

  // Make the role handoffs using real, signed-in test Passport sessions.
  const captains={};
  let member;
  for(const [n,name] of names.entries()){
    const {invite}=await cmd("invite",{team:name});
    assert.match(invite,/^[0-9a-f]{48}$/);
    assert.ok(!JSON.stringify(run).includes(invite));
    for(let i=0;i<6;i++){
      const alias="team-player-"+n+"-"+i;
      const auth=(await signIn(alias,name+" Player"+(i+1),30+n*8+i)).cookie;
      if(i===0&&n===0)await cmd("join",{team:name,invite},auth,422);
      database().prepare("UPDATE wpu_persons SET birth_date='1985-01-10' WHERE id=(SELECT a.person_id FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?)").run(alias+"@solo.wpu.test");
      await cmd("join",{team:name,invite},auth);
      assert.equal(run.streams,undefined);
      if(i===0)captains[name]=auth;
      if(i===1&&n===0)member=auth;
      if(i===0&&n===0)await cmd("join",{team:name,invite},auth,409);
    }
    await getRun();
    await cmd("captain",{team:name,player:team(name).members[0].id});
    await cmd("check-in",{team:name});
  }
  assert.equal(run.teams.reduce((sum,t)=>sum+t.registered,0),36);
  const captainRead=(await get(captains.Manshi)).data.run;
  assert.equal(captainRead.teams.find(t=>t.name==="Summit").members,undefined);
  assert.equal(captainRead.teams.find(t=>t.name==="Manshi").members[0].captain,true);
  await cmd("lock-registration",{},member,403);
  await cmd("lock-registration");
  await cmd("advance",{},organiser,409);
  const sidesFor=(f)=>Object.fromEntries(f.teams.map((name,i)=>[i?"b":"a",{name,players:team(name).members}]));
  function getLineups(f){
    const state=newFixture(undefined,sidesFor(f));
    return {a:suggestLineup(state,"a"),b:suggestLineup(state,"b")};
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
    await cmd("submit-lineup",{fixture:fId,lineup:picks.a},captains[a]);
    if(fId==="A1"){
      const theirRun=(await get(captains[b])).data.run;
      assert.equal(theirRun.fixtures.find(f=>f.id===fId).lineups,undefined);
    }
    await cmd("submit-lineup",{fixture:fId,lineup:picks.b},captains[b]);
    await cmd("lock-lineups",{fixture:fId});
    await cmd("schedule",{fixture:fId});
    return picks;
  }
  async function play(fId,scores){
    for(let i=0;i<scores.length;i++){
      const match="m"+(i+1);
      await cmd("start",{fixture:fId,match});
      await cmd("score",{fixture:fId,match,outcome:outcome(...scores[i])});
    }
    await cmd("verify",{fixture:fId});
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
  for(const f of run.fixtures)await play(f.id,f.id==="A3"?[[11,9],[0,11],[11,9],[0,11],[11,9]]:standard);
  assert.deepEqual(run.standings.A.map(x=>[x.team,x.points]),[["Manshi",6],["Summit",3],["River",0]]);
  await cmd("advance");
  assert.deepEqual(fixture("S1").teams,["Manshi","Metro"]);
  await setup("S2");
  const s2Courts=fixture("S2").courts;
  const savedRevision=revision;
  reopen();
  await getRun();
  assert.equal(revision,savedRevision);
  assert.equal(run.streams[1].provider,"YouTube");

  await cmd("correct-score",{fixture:"A3",match:"m1",outcome:outcome(0,11),reason:"Checked scorecard"});
  assert.equal(run.pending.changesDraw,true);
  assert.deepEqual(run.pending.previousDraw,["Manshi vs Metro","Hive vs Summit"]);
  assert.deepEqual(run.pending.proposedDraw,["River vs Metro","Hive vs Summit"]);
  assert.deepEqual(fixture("S1").teams,["Manshi","Metro"]);
  await cmd("resolve-correction",{accept:true,note:"Confirmed before kickoff"});
  assert.equal(run.lastCorrection.decision,"accepted");
  assert.deepEqual(run.standings.A.slice(0,2).map(row=>row.team),["River","Summit"]);
  assert.deepEqual(fixture("S1").teams,["River","Metro"]);
  assert.deepEqual(fixture("S2").courts,s2Courts);
  await setup("S1");
  await cmd("start",{fixture:"S1",match:"m1"});
  await cmd("correct-score",{fixture:"A3",match:"m1",outcome:outcome(11,9),reason:"Test downstream lock"});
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
  reopen();
  await getRun();
  assert.equal(run.champion,"River");
  assert.equal(database().prepare("SELECT COUNT(*) AS n FROM wpu_private_team_editions WHERE event_id=?").get(id).n,revision);
  assert.throws(()=>database().prepare("DELETE FROM wpu_private_team_editions WHERE event_id=?").run(id),/append-only/);
  assert.equal(database().prepare("SELECT published_revision FROM wpu_studio_events WHERE id=?").get(id).published_revision,null);
  assert.equal(database().prepare("SELECT COUNT(*) AS n FROM wpu_event_registration WHERE event_id=?").get(id).n,0);
  await get(outsider,404);
  await request("/events/"+event.slug,{status:404});
  console.log("Private six-team HTTP acceptance passed, including 36 Passport registrations, D1-shaped storage reopen, draw-changing correction and verified final.");
}
