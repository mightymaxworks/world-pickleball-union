import { defaultPlan } from "../src/lib/scheduling/planner.ts";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { clubRules, newFixture, slotName, suggestLineup } from "../src/lib/team-events/fixture.ts";

export async function verifyTeamPhase1(sandbox,id){
  const {request,signIn,organiser,query,reopen,clockControl,base,managedEvent}=sandbox;
  const api="/api/event-studio/private-team", teamNames=["Test Harbour","Test Summit"];
  const rules=clubRules();
  rules.slots[0]={...rules.slots[0],category:"men-singles",minAge:19};
  let revision=0,run;
  async function cmd(action,fields={},cookie=organiser,status=200){
    const {data}=await request(api,{cookie,status,body:{action,event:id,revision,...fields}});
    if(status===200)({run,revision}=data);
    return data;
  }
  async function read(cookie=organiser){
    return (await request(api+"?event="+id,{cookie})).data;
  }
  const search=(q,cookie=organiser,status=200)=>request(api+"?"+new URLSearchParams({event:id,view:"passport-search",q}),{cookie,status});
  const members=name=>run.teams.find(team=>team.name===name).members;
  const cap=new Map();
  const passport=async(alias,name,index)=>{
    const {cookie}=await signIn(alias,name,index);
    const [profile]=await query(`UPDATE wpu_persons SET birth_date='1985-01-10'
      WHERE id=(SELECT person_id FROM wpu_accounts JOIN wpu_auth_emails ON account_id=wpu_accounts.id WHERE email_normalized=?)
      RETURNING id`,alias+"@solo.wpu.test");
    const [row]=await query("SELECT public_player_code AS code,visibility FROM wpu_player_profiles WHERE person_id=?",profile.id);
    assert.equal(row.visibility,"private");
    return {cookie,code:row.code};
  };
  const harbour=await passport("p1-harbour","Darren Phaseone",30);
  const summit=await passport("p1-summit","Alex Summit",32);
  const other=await passport("p1-other","Jordan Harbour",34);
  const browser=process.env.WPU_QA_TEAM_PHASE1_BROWSER==="1"?await import("./private-team-phase1-browser.mjs"):null;
  await cmd("create",{format:"single-elimination",teamNames,rules});
  assert.deepEqual((await search("darren")).data.players,[{name:"Darren Phaseone",code:harbour.code}]);
  assert.deepEqual((await search(harbour.code.toLowerCase())).data.players,(await search("darren")).data.players);
  await search("darren",summit.cookie,404);
  if(browser){
    await browser.addTeamPassport(base,id,organiser,teamNames[0],harbour.code);
    ({run,revision}=await read());
  }else await cmd("add-roster-player",{team:teamNames[0],passportCode:harbour.code});
  await cmd("add-roster-player",{team:teamNames[1],passportCode:harbour.code},organiser,409);
  await cmd("add-roster-player",{team:teamNames[0],passportCode:other.code});
  await cmd("add-roster-player",{team:teamNames[1],passportCode:summit.code});
  for(const [team,owner] of [[teamNames[0],harbour],[teamNames[1],summit]]){
    const add=(lastName,gender)=>cmd("add-roster-player",{team,player:{firstName:"Test",lastName,birthDate:team===teamNames[0]?"1985-02-01":"1986-02-01",gender}});
    if(team===teamNames[1])await add("Starter A","female");
    await add("Starter B","male");
    await add("Reserve Man","male");
    await add("Reserve Woman","female");
    for(const p of members(team).filter(p=>p.name.includes("Reserve")))await cmd("set-reserve",{team,player:p.id,reserve:true});
    const players=members(team);
    await cmd("captain",{team,player:players.find(p=>p.manual).id},organiser,422);
    await cmd("captain",{team,player:players[0].id});
    await cmd("check-in",{team});
    cap.set(team,owner.cookie);
  }
  await cmd("lock-registration");
  await search(harbour.code,organiser,409);
  const tie=run.fixtures[0], {id:fixture}=tie;
  const lineups=Object.fromEntries(tie.teams.map((name,i)=>{
    const side=i?"b":"a",own={name,players:members(name).filter(p=>!p.reserve)};
    return [side,suggestLineup(newFixture({...rules,minRoster:1},{a:own,b:own}),side)];
  }));
  const home=tie.teams[0],away=tie.teams[1],a=cap.get(home),b=cap.get(away);
  const initial=new Date();
  clockControl.set(initial.toISOString());
  const deadline=new Date(initial.getTime()+120000).toISOString();
  await cmd("set-lineup-deadline",{fixture,deadline},a,403);
  await cmd("set-lineup-deadline",{fixture,deadline:initial.toISOString()},organiser,422);
  if(browser){
    await browser.saveDeadline(base,id,organiser,tie.teams,deadline);
    ({run,revision}=await read());
  }else await cmd("set-lineup-deadline",{fixture,deadline});
  const saved=run.fixtures[0].deadline;
  assert.ok(Date.parse(saved)>initial.getTime());
  if(browser)await browser.verifyDeadlineDisplay(base,id,a,saved);
  const reserve=members(home).find(p=>p.name==="Test Reserve Man").id;
  const ineligible=members(home).find(p=>p.name==="Test Reserve Woman").id;
  await cmd("submit-lineup",{fixture,lineup:{...lineups.a,m1:[reserve]}},a,422);
  await cmd("submit-lineup",{fixture,lineup:lineups.a},a);
  assert.equal((await read(b)).run.fixtures[0].lineups,undefined);
  clockControl.set(saved);
  assert.match((await cmd("submit-lineup",{fixture,lineup:lineups.b},b,409)).error,/deadline has passed/);
  await cmd("set-lineup-deadline",{fixture,deadline:null});
  await cmd("submit-lineup",{fixture,lineup:lineups.b},b);
  await cmd("lock-lineups",{fixture});
  const publicationTrial=managedEvent&&process.env.WPU_QA_GUIDED_COURT_PLANNER==="1";
  const schedule=(body,status=200)=>request("/api/event-studio/schedule",{cookie:organiser,status,body:{event:id,...body}});
  if(publicationTrial){
    const venue=defaultPlan(managedEvent.draft.date);
    const saved=await schedule({revision:0,privateFixtures:true,book:{plans:[venue]}});
    assert.equal(saved.data.book.publication.stage,"private");
  }
  await cmd("schedule",{fixture});
  if(publicationTrial){
    const publicBoard="/events/"+managedEvent.slug+"?view=courts";
    assert.doesNotMatch((await request(publicBoard)).data,/wpu-match-times/);
    const {data:board}=await request("/api/event-studio/run?view=schedule&event="+id,{cookie:organiser});
    assert.equal(board.basis,undefined);
    assert.ok(board.publicationBasis);
    const updateKey=managedEvent.slug+"/"+managedEvent.draft.divisions.find(d=>d.kind==="team").id;
    const actors=[harbour.cookie,summit.cookie,other.cookie];
    const feed=async cookie=>(await request("/api/passport/updates",{cookie})).data;
    for(const actor of actors)assert.ok(!(await feed(actor)).updates.some(u=>u.key===updateKey),"Private team fixture never appears in My Updates");
    await schedule({action:"publish-fixtures",revision:1,basis:board.publicationBasis});
    assert.match((await request(publicBoard)).data,/wpu-match-times/);
    const snapshotAfterPublish=await read();
    const cards=[];
    for(const cookie of actors){
      const payload=await feed(cookie);
      assert.equal(payload.teamUnavailable,undefined,"Native team update projection must be available");
      const card=payload.updates.find(u=>u.key===updateKey);
      if(card){assert.equal(card.kind,"scheduled");assert.ok(card.match?.court);assert.equal(card.href,"/passport/entries?event="+managedEvent.slug);
        assert.doesNotMatch(JSON.stringify(card),/personalMatchCode|fixture|Darren Phaseone|Alex Summit|Jordan Harbour|inviteDigest/i);
        cards.push({cookie,card});}
    }
    assert.ok(cards.length>0,"At least one verified lineup player gets their own real native booking");
    assert.ok(!(await feed(organiser)).updates.some(u=>u.key===updateKey),"Organiser role alone does not grant personal player notices");
    assert.match((await request(cards[0].card.href,{cookie:cards[0].cookie})).data,/My team matches/);
    assert.deepEqual(await read(),snapshotAfterPublish,"Player update and entries reads must not create an edition");
    if(base){
      const {chromium}=await import("playwright");
      const playerBrowser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
      try{for(const [width,locale] of [[390,"zh-Hans"],[1440,"en"]]){
        const page=await playerBrowser.newPage({viewport:{width,height:900}}),token=cards[0].cookie,idx=token.indexOf("=");
        await page.context().addCookies([{url:"https://localhost",name:token.slice(0,idx),value:token.slice(idx+1),secure:true,httpOnly:true}]);
        await page.addInitScript(locale=>localStorage.setItem("waypoint.locale.world-pickleball-union",locale),locale);
        await page.goto(base+"/passport/updates");
        const card=page.locator(".wp-updates-card").filter({has:page.locator('a[href="'+cards[0].card.href+'"]')});
        await card.getByRole("heading",{name:locale==="zh-Hans"?"比赛已安排":"Match scheduled",exact:true}).waitFor();
        await card.getByRole("link",{name:locale==="zh-Hans"?"查看我的赛程":"View my schedule",exact:true}).click();
        await page.getByRole("heading",{name:locale==="zh-Hans"?"我的团体比赛":"My team matches",exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
        await page.close();
      }}finally{await playerBrowser.close();}
    }
    console.log("Native managed team player updates: private fixture fence, verified lineup recipient, scoped entries, no writes, bilingual mobile/desktop.");
    {
      const division=managedEvent.draft.divisions.find(d=>d.kind==="team").id;
      const reviewApi=(fields={},status=200)=>request(api,{cookie:organiser,status,
        body:{event:id,action:"review-team-move",revision,division,fixture,match:"m1",...fields}});
      const original=await read();
      const {data:{preview}}=await reviewApi({preview:true});
      assert.ok(preview.after.start>preview.before.start&&preview.before.date===preview.after.date);
      assert.deepEqual(await read(),original,"Team preview writes no edition or booking.");
      const approval={receipt:preview.receipt,expiresAt:preview.expiresAt,court:preview.court,start:preview.start};
      await reviewApi(approval,409);
      await reviewApi({...approval,confirmed:true,revision:revision-1},409);
      await reviewApi({...approval,confirmed:true,receipt:"0".repeat(64)},409);
      clockControl.set(new Date(preview.expiresAt+1000).toISOString());
      await reviewApi({...approval,confirmed:true},409);
      clockControl.set(saved);
      assert.deepEqual(await read(),original,"Missing, wrong, expired and stale confirmation do not move the team match.");
      await query("UPDATE wpu_event_schedule_drafts SET revision=revision+1 WHERE event_id=?",id);
      await reviewApi({...approval,confirmed:true},409);
      const [publication]=await query("SELECT published_at FROM wpu_studio_events WHERE id=?",id);
      await query("UPDATE wpu_studio_events SET published_at=? WHERE id=?",saved,id);
      const {data:{preview:reissued}}=await reviewApi({preview:true});
      await query("UPDATE wpu_studio_events SET published_at=? WHERE id=?",publication.published_at,id);
      await reviewApi({...reissued,confirmed:true},409);
      const [synthetic]=await query("SELECT state_json FROM wpu_private_team_editions WHERE event_id=? AND revision=?",id,revision);
      const seeded=JSON.parse(synthetic.state_json);
      const booked=seeded.tournament.fixtures.find(f=>f.id===fixture).state;
      booked.started.push("m2");
      delete booked.courts.m2;
      await appendTrialEdition(JSON.stringify(seeded));
      try{
        const {data:blocked}=await reviewApi({preview:true},422);
        assert.match(blocked.error,/active match has no reliable court booking/);
      }finally{await appendTrialEdition(synthetic.state_json);}
      const {data:{preview:fresh}}=await reviewApi({preview:true});
      const approved=await reviewApi({receipt:fresh.receipt,expiresAt:fresh.expiresAt,court:fresh.court,start:fresh.start,confirmed:true});
      ({run,revision}=approved.data);
      assert.equal(run.fixtures[0].courts.m1.start,fresh.after.start);
      assert.equal(run.fixtures[0].courts.m1.court,fresh.court);
      for(const slot of rules.slots.slice(1))assert.deepEqual(run.fixtures[0].courts[slot.id],original.run.fixtures[0].courts[slot.id]);
      await cmd("move-match",{fixture,match:"m1",...original.run.fixtures[0].courts.m1});
      console.log("One team line: reviewed later slot, read-only preview, stale lease, unsafe active booking, and exact confirmed booking passed.");
    }
    if(base){
      // Local native D1 fixture only: two existing bookings overlap as if imported
      // from a legacy schedule. Keep the production booking guards intact.
      const [original]=await query("SELECT state_json FROM wpu_private_team_editions WHERE event_id=? AND revision=?",id,revision);
      const snapshot=JSON.parse(original.state_json);
      const target=snapshot.tournament.fixtures.find(f=>f.id===fixture);
      const first=rules.slots[0],next=rules.slots[1];
      target.state.courts[next.id]={...target.state.courts[first.id]};
      await appendTrialEdition(JSON.stringify(snapshot));
      const edition=revision;
      try{
        const {data:{attention}}=await request("/api/event-studio/run?view=attention&event="+id,{cookie:organiser});
        const item=attention.items.find(i=>i.team?.fixture===fixture&&i.team.line===next.id);
        assert.ok(item,"The published team tie returns an exact team-line Attention task.");
        const {verifyTeamAttentionLine}=await import("./private-team-phase1-browser.mjs");
        await verifyTeamAttentionLine(base,id,organiser,item,slotName(next),slotName(first));
        const [after]=await query("SELECT revision,state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",id);
        assert.equal(after.revision,edition,"Opening the exact team line creates no edition.");
        assert.equal(after.state_json,JSON.stringify(snapshot),"Opening the exact team line is read-only.");
        {
          const move=attention.items.find(i=>i.team?.fixture===fixture&&i.team.line===first.id);
          assert.ok(move?.team.proposal,"A booked, planned verified team line can offer one fix.");
          const {verifyTeamAttentionMove}=await import("./private-team-phase1-browser.mjs");
          const latest=async()=>(await query("SELECT revision,state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",id))[0];
          await verifyTeamAttentionMove(base,id,organiser,move,async()=>assert.deepEqual(await latest(),after));
          const confirmed=await latest();
          revision=confirmed.revision;
          assert.equal(revision,edition+1);
          const courts=JSON.parse(confirmed.state_json).tournament.fixtures.find(f=>f.id===fixture).state.courts;
          assert.ok(courts[first.id].start>target.state.courts[first.id].start);
          assert.deepEqual(courts[next.id],target.state.courts[next.id],"Team confirmation leaves the other line alone.");
        }
      }finally{
        const [latest]=await query("SELECT MAX(revision) AS revision FROM wpu_private_team_editions WHERE event_id=?",id);
        revision=latest.revision;
        await appendTrialEdition(original.state_json);
      }
    }
  }
  async function appendTrialEdition(state){
    // Isolated D1 only. Even a synthetic scenario must preserve append-only history.
    const [inserted]=await query("INSERT INTO wpu_private_team_editions(event_id,revision,actor_account_id,action,state_json) SELECT event_id,revision+1,actor_account_id,'qa-fixture',? FROM wpu_private_team_editions WHERE event_id=? AND revision=? RETURNING revision",
      state,id,revision);
    assert.ok(inserted);
    revision=inserted.revision;
  }
  const courts=run.fixtures[0].courts;
  const requestBody={fixture,match:"m1",outPlayer:lineups.a.m1[0],reserve,reason:"Test injury"};
  await cmd("request-substitution",requestBody,other.cookie,403);
  await cmd("request-substitution",{...requestBody,reserve:ineligible},a,422);
  if(browser){
    await browser.requestReserve(base,id,a,requestBody);
    ({run,revision}=await read());
  }else await cmd("request-substitution",requestBody,a);
  assert.deepEqual(run.fixtures[0].lineups,lineups);
  assert.equal(run.fixtures[0].substitutions[0].status,"pending");
  assert.equal((await read(b)).run.fixtures[0].substitutions.length,0);
  assert.match((await cmd("start",{fixture,match:"m1"},organiser,409)).error,/pending substitution/);
  const decision={fixture,match:"m1",side:"a",note:"Test organiser decision"};
  await cmd("review-substitution",{...decision,approve:true},a,403);
  await cmd("review-substitution",{...decision,approve:true,note:" "},organiser,422);
  await cmd("review-substitution",{...decision,approve:false});
  assert.deepEqual(run.fixtures[0].lineups,lineups);
  assert.equal((await read(a)).run.fixtures[0].substitutions[0].status,"declined");
  await cmd("request-substitution",requestBody,a);
  if(browser){
    await browser.approveReserve(base,id,organiser,tie.teams);
    ({run,revision}=await read());
  }else await cmd("review-substitution",{...decision,approve:true});
  assert.deepEqual(run.fixtures[0].courts,courts);
  assert.deepEqual(run.fixtures[0].lineups.a.m1,[reserve]);
  assert.equal((await read(a)).run.fixtures[0].substitutions[0].status,"approved");
  let officialReceipt;
  if(managedEvent){
    const referee=await passport("p1-line-referee","Team Line Referee",35);
    const division=managedEvent.draft.divisions.find(d=>d.kind==="team").id;
    const official="/api/event-studio/official";
    await cmd("team-official-assign",{fixture,match:"m1",playerCode:referee.code},a,403);
    if(browser){
      await browser.assignTeamOfficial(base,id,organiser,tie.teams,referee.code);
      ({run,revision}=await read());
    }else await cmd("team-official-assign",{fixture,match:"m1",playerCode:referee.code});
    let assigned=(await request(official,{cookie:referee.cookie})).data.fixtures.find(row=>row.event===id);
    assert.equal(assigned.pointScoring,true);
    assert.equal(assigned.doubles,false);
    assert.equal(assigned.status,"upcoming");
    assert.ok(assigned.names[0].includes("Reserve Man"));
    assert.equal((await request(official,{cookie:other.cookie})).data.fixtures.some(row=>row.event===id),false);
    let device=randomUUID();
    async function officiate(action,fields={},status=200,cookie=referee.cookie){
      const result=await request(official,{cookie,status,body:{event:id,division,match:assigned.id,action,revision:assigned.revision,
        boardRevision:assigned.rally?.revision,device,receipt:randomUUID(),...fields}});
      if(status===200)assigned=result.data.match;
    }
    await officiate("start-match",{},404,other.cookie);
    await officiate("start-match",{},409);
    clockControl.set(run.eventDate+"T09:30:00Z");
    await officiate("start-match");
    await officiate("rally-claim");
    await officiate("rally-edit",{rally:{type:"game",serve:"a",a:0,b:0}});
    const saved={receipt:randomUUID(),rally:{type:"rally",winner:"a"}};
    await officiate("rally-edit",saved);
    await officiate("rally-edit",saved);
    assert.deepEqual(assigned.rally.board.score,[1,0]);
    const courtPage=(await request("/events/"+managedEvent.slug+"?view=courts")).data.replaceAll("<!-- -->","");
    assert.match(courtPage,/Live score 1–0/);
    await officiate("rally-edit",{rally:{type:"undo"}});
    ({run,revision}=await read());
    await cmd("score",{fixture,match:"m1",outcome:{kind:"score",a:11,b:5}},organiser,409);
    await cmd("rally-release",{fixture,match:"m1"});
    await officiate("rally-edit",{rally:{type:"rally",winner:"a"}},409);
    device=randomUUID();
    await officiate("rally-claim");
    assert.deepEqual(assigned.rally.board.score,[0,0]);
    for(let i=0;i<11;i++)await officiate("rally-edit",{rally:{type:"rally",winner:"a"}});
    officialReceipt=randomUUID();
    await officiate("rally-submit",{receipt:officialReceipt});
    await officiate("rally-submit",{receipt:officialReceipt});
    assert.equal(assigned.status,"reported");
    ({run,revision}=await read());
    assert.equal(run.fixtures[0].scores.m1,undefined);
    assert.equal(run.fixtures[0].officials.m1.report.id,officialReceipt);
    assert.equal((await read(a)).run.fixtures[0].officials,undefined);
  }else await cmd("start",{fixture,match:"m1"});
  await cmd("request-substitution",{...requestBody,outPlayer:reserve},a,409);
  await reopen();
  const savedTie=(await read()).run.fixtures[0];
  assert.equal(savedTie.substitutions[0].status,"approved");
  assert.deepEqual(savedTie.lineups.a.m1,[reserve]);
  if(managedEvent){
    const division=managedEvent.draft.divisions.find(d=>d.kind==="team");
    const page="/events/"+managedEvent.slug;
    const path=page+"/results/"+division.id;
    const scope="/api/event-studio/run?"+new URLSearchParams({event:id});
    await request(scope.replace("?", "?view=schedule&"),{cookie:organiser});
    const board=(await request(page+"?view=courts")).data;
    assert.match(board,/Managed Team Trial/);
    assert.doesNotMatch(board,/Test Reserve Man|Darren Phaseone/);
    assert.equal((await request(api+"?event="+id,{cookie:a})).data.run.matchDay.rows.length>0,true);
    await cmd("score",{fixture,match:"m1",outcome:{kind:"score",a:11,b:5}},organiser,409);
    await cmd("score",{fixture,match:"m1",officialReceipt});
    assert.deepEqual(run.fixtures[0].scores.m1,{kind:"score",a:11,b:0});
    for(const slot of rules.slots.slice(1)){
      clockControl.advance(45);
      await cmd("start",{fixture,match:slot.id});
      await cmd("score",{fixture,match:slot.id,outcome:{kind:"score",a:11,b:5}});
    }
    await cmd("verify",{fixture});
    await cmd("publish-results",{confirmed:true});
    assert.match((await request(path)).data,/Team champion/);
    const exported=(await request(api+"?"+new URLSearchParams({event:id,view:"export",file:"json"}),{cookie:organiser})).data;
    assert.equal(exported.verifiedResults.ties.length,1);
    assert.doesNotMatch(JSON.stringify(exported),/inviteDigest|Test Reserve Man/);
    const {data:{closeout}}=await request(scope+"&view=event-closeout",{cookie:organiser});
    assert.equal(closeout.status,"ready");
    const response=await request("/api/event-studio/run",{cookie:organiser,body:{event:id,action:"sign-event-closeout",basis:closeout.basis,confirmed:true}});
    assert.equal(response.data.closeout.status,"closed");
    assert.deepEqual(response.data.closeout.receipt.divisions.map(d=>d.id),[division.id]);
    console.log("Approved organiser team pilot: captain views, assigned referee point scoring, retry and handover, verified team results, export and event receipt passed.");
  }else assert.equal((await query("SELECT published_revision FROM wpu_studio_events WHERE id=?",id))[0].published_revision,null);
  console.log("Phase 1: private Passport name/ID, manual entry, reserve eligibility, deadline, blind submissions, decline/approval, match protection and storage reopen passed.");
}
