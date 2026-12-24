import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {defaultPlan} from "../src/lib/scheduling/planner.ts";
import {newDivision} from "../src/lib/events/competition.ts";
import {matchReference} from "../src/lib/tournaments/match-reference.ts";

export async function verifyHostOnboarding({request,signIn,staff,staffToken,query}){
  const [host,outsider]=await Promise.all([signIn("first-host","First Host",63),signIn("unrelated-host","Other Host",64)]);
  const api="/api/event-studio/host",review="/api/control/tournament-hosts";
  const dashboard="/api/workspaces/tournament-admin",dashboardPage="/workspaces/tournament-admin";
  await request(api,{status:401});
  await request(dashboard,{status:401});
  await request(dashboard,{cookie:outsider.cookie,accessToken:staffToken,status:403});
  assert.match((await request(dashboardPage,{cookie:outsider.cookie})).data,/does not have tournament approval access/);
  assert.doesNotMatch((await request("/workspaces",{cookie:outsider.cookie})).data,/Tournament admin/);
  assert.match((await request("/workspaces",{cookie:staff})).data,/Tournament admin/);
  const enquiry={form_type:"competition",organisation:"Fictional East Coast enquiry",country:"Singapore",
    name:"Fictional contact",email:"enquiry@solo.wpu.test",interest:"Venue",date:"Next summer",
    message:"A venue proposal, not a host application.",consent:"yes"};
  await request("/api/inquiries",{status:201,body:enquiry});
  await request("/api/inquiries",{status:201,body:{...enquiry,form_type:"membership",organisation:"Matching membership not for tournament admin",contactName:"Member contact"}});
  const outsiderPage=(await request(dashboardPage,{cookie:outsider.cookie})).data;
  assert.doesNotMatch(outsiderPage,/Fictional East Coast enquiry|enquiry@solo.wpu.test/);
  const [identity]=await query(`SELECT a.id AS account_id,p.public_player_code AS code FROM wpu_auth_emails e
    JOIN wpu_accounts a ON a.id=e.account_id JOIN wpu_player_profiles p ON p.person_id=a.person_id
    WHERE e.email_normalized='first-host@solo.wpu.test'`);
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  env.WPU_SELF_SERVE_HOSTING_PASSPORTS=identity.code.slice(0,-1);
  await request(api,{cookie:host.cookie,status:404});
  env.WPU_SELF_SERVE_HOSTING_ACCOUNTS=identity.account_id;
  await request(api,{cookie:host.cookie});
  delete env.WPU_SELF_SERVE_HOSTING_ACCOUNTS;
  env.WPU_SELF_SERVE_HOSTING_PASSPORTS="invalid, "+identity.code.toLowerCase()+" ";
  env.WPU_SELF_SERVE_HOSTING_ENABLED="false";
  await request(api,{cookie:host.cookie,status:404});
  const pausedDashboard=(await request(dashboardPage+"?view=enquiries",{cookie:staff})).data;
  assert.match((await request(dashboardPage+"?view=history",{cookie:staff})).data,/Host applications are not open yet/);
  assert.match(pausedDashboard,/Competition enquiries/);
  assert.match(pausedDashboard.replaceAll("<!-- -->",""),/1 pending enquiry/);
  assert.match(pausedDashboard,/Fictional East Coast enquiry/);
  assert.doesNotMatch(pausedDashboard,/Matching membership not for tournament admin|Approve host/);
  assert.match(pausedDashboard,/wpu-public/);
  await request(dashboard,{cookie:staff,status:409});
  env.WPU_SELF_SERVE_HOSTING_ENABLED="true";
  assert.match((await request("/event-studio",{cookie:host.cookie})).data,/Save private draft/);
  const fields={name:"Test Venue Club",title:"First Host Test",date:new Date(Date.now()+9*86400000).toISOString().slice(0,10),venue:"Fictional Indoor Courts",timezone:"Asia/Singapore"};
  const save=(action,revision,status=200)=>request(api,{cookie:host.cookie,status,body:{...fields,action,revision}});
  assert.equal((await save("save",0)).data.draft.state,"draft");
  await request(api,{cookie:outsider.cookie,status:404});
  assert.deepEqual((await request("/api/event-studio",{cookie:host.cookie})).data.organisations,[]);
  const ready=(await save("request",1)).data.draft;
  assert.equal(ready.state,"requested");
  await save("save",1,409);
  await request(review,{cookie:host.cookie,accessToken:staffToken,status:403});
  await request(review,{cookie:staff,status:403});
  const guarded=(await request(review,{cookie:staff,accessToken:staffToken})).data.hosts;
  const [candidate]=(await request(dashboard,{cookie:staff})).data.hosts;
  assert.deepEqual(guarded,[candidate]);
  assert.equal(candidate.draft.title,fields.title);
  assert.equal(guarded.length,1,"public enquiries must never become approvable host applications");
  assert.match((await request(dashboardPage+"?view=history",{cookie:staff})).data,/First Host Test/);
  const payload=(decision,revision)=>({id:candidate.id,revision,decision,note:"Fictional venue check."});
  await request(dashboard,{cookie:host.cookie,status:403,body:payload("approve",2)});
  const [reviewer]=await query("SELECT id FROM wpu_role_assignments WHERE role='wpu_admin' AND scope_type='global' AND revoked_at IS NULL");
  assert.ok(reviewer?.id);
  await query("UPDATE wpu_role_assignments SET revoked_at=datetime('now') WHERE id=?",reviewer.id);
  await request(dashboard,{cookie:staff,status:403,body:payload("approve",2)});
  await query("UPDATE wpu_role_assignments SET revoked_at=NULL WHERE id=?",reviewer.id);
  const operator=await signIn("wpu-operations","WPU Operations",75);
  const [operatorId]=await query("SELECT account_id FROM wpu_auth_emails WHERE email_normalized='wpu-operations@solo.wpu.test'");
  const id=operatorId.account_id;
  await query("INSERT INTO wpu_organisation_intake_reviewers(account_id) VALUES(?)",id);
  await query("INSERT INTO wpu_federation_publishers(account_id) VALUES(?)",id);
  // Two independent staff grants or an unrelated organising workspace do not suffice.
  await request(dashboard,{cookie:operator.cookie,status:403});
  const club=randomUUID();
  await query("INSERT INTO wpu_organisations(id,name,status,organisation_type) VALUES(?,'Other test club','verified','tournament_organiser')",club);
  const grant=randomUUID();
  await query("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES(?,?,'organiser','organisation',?)",grant,id,club);
  await request(dashboard,{cookie:operator.cookie,status:403});
  const wpuOrg=randomUUID();
  await query("INSERT INTO wpu_organisations(id,name,status,organisation_type) VALUES(?,'World Pickleball Union','verified','international')",wpuOrg);
  await query("UPDATE wpu_role_assignments SET scope_id=? WHERE id=?",wpuOrg,grant);
  assert.match((await request("/workspaces",{cookie:operator.cookie})).data,/Tournament admin/);
  assert.deepEqual((await request(dashboard,{cookie:operator.cookie})).data.hosts,[candidate]);
  await query("UPDATE wpu_federation_publishers SET revoked_at=datetime('now') WHERE account_id=?",id);
  await request(dashboard,{cookie:operator.cookie,status:403,body:payload("approve",2)});
  await query("UPDATE wpu_federation_publishers SET revoked_at=NULL WHERE account_id=?",id);
  const decide=(decision,revision,status=200)=>request(dashboard,{cookie:operator.cookie,status,body:payload(decision,revision)});
  await decide("changes",2);
  assert.equal((await request(api,{cookie:host.cookie})).data.draft.state,"changes");
  await save("request",3);
  await decide("approve",2,409);
  await decide("approve",4);
  await decide("approve",4,409);
  const {data:{events,organisations}}=await request("/api/event-studio",{cookie:host.cookie});
  assert.equal(organisations.length,1);
  const [event]=events;
  assert.equal(events.length,1);
  assert.equal(event.publishedRevision,null);
  await request("/events/"+event.slug,{status:404});
  assert.deepEqual((await request("/api/event-studio",{cookie:outsider.cookie})).data.events,[]);
  const audit=await query("SELECT revision,state FROM wpu_tournament_host_audit WHERE account_id=? ORDER BY revision",candidate.id);
  assert.deepEqual(audit.map(x=>x.state),["draft","requested","changes","requested","approved"]);
  const initial=(await request("/api/event-studio/schedule?view=publication&event="+event.id,{cookie:host.cookie})).data;
  assert.equal(initial.stage,"private","new host starts private before any plan exists");
  await verifyOrganiserDay({request,signIn,query,host,event,fields,managed:false});
}

export async function verifyOrganiserDay({request,signIn,query,host,event,fields,managed,category="singles",poolCount=1,base,inlineTrial=false,resultTrial=false,scoringTrial=false}){
  const callPilot=managed&&category==="womens-singles"&&process.env.WPU_QA_EVENT_CALLS==="1";
  const division={...newDivision(category,randomUUID(),[]),format:inlineTrial||scoringTrial?"pools":"round-robin",capacity:inlineTrial?13:8,
    ...(inlineTrial?{poolAdvance:1,matchFormats:{pool:1,knockout:5,rules:{pool:{mode:"rally",target:15,margin:2},knockout:{mode:"rally",target:21,margin:2}}}}:{})};
  const {data:{event:updated}}=await request("/api/event-studio",{cookie:host.cookie,body:{action:"save",id:event.id,revision:event.revision,draft:{...event.draft,divisions:[division]}}});
  if(!managed)globalThis[Symbol.for("__cloudflare-context__")].env.WPU_HOST_ACCEPTANCE_EVENT_ID=event.id;
  await request("/api/event-studio",{cookie:host.cookie,body:{action:"publish",id:event.id,revision:updated.revision}});
  const page=(await request("/events/"+event.slug)).data;
  assert.ok(page.includes(fields.title));
  assert.match(page,/Registration not open/);
  assert.match(page,/WPU acceptance test event/);
  const calendar=(await request("/events?from="+fields.date+"&to="+fields.date)).data;
  assert.ok(!calendar.includes(fields.title));
  await request("/api/event-studio/run",{cookie:host.cookie,status:404,body:{event:event.id,action:"seed-harbour-courts",confirmed:true}});
  assert.match(page,/Match-day schedule/);
  assert.match((await request("/events/"+event.slug+"?view=courts")).data,/Venue court board/);
  const {data:{singlesLive}}=await request("/api/event-studio/entries?event="+event.id,{cookie:host.cookie});
  assert.equal(singlesLive,true);
  const params={event:event.id,division:division.id};
  const options={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional entry."};
  if(managed)await request("/api/event-studio/entries",{cookie:host.cookie,status:422,body:{...params,action:"save-setup",eventRevision:updated.revision,setupRevision:0,settings:{...options,amount:100}}});
  const {data:{setup}}=await request("/api/event-studio/entries",{cookie:host.cookie,body:{...params,action:"save-setup",eventRevision:updated.revision,setupRevision:0,settings:options}});
  await request("/api/event-studio/entries",{cookie:host.cookie,body:{...params,action:"open",setupRevision:setup.revision}});
  const choices=(await request("/api/event-studio/run?"+new URLSearchParams({event:event.id,view:"desk"}),{cookie:host.cookie})).data.divisions;
  assert.ok(choices.some(c=>c.id===division.id&&c.entrantKind==="singles"));
  let firstPlayer;
  const entryCookies=new Map();
  for(const n of Array.from({length:inlineTrial?13:poolCount===2?4:3},(_,i)=>i+1)){
    const {cookie}=await signIn("host-entrant-"+n,"Test Entrant "+n,category==="womens-singles"?65+(n-1)*2:64+n);
    firstPlayer??=cookie;
    const entry={event:event.slug,division:division.id};
    await request("/api/events/entries",{cookie,body:{...entry,action:"birthDate",birthDate:"1990-01-01"}});
    const {data}=await request("/api/events/entries",{cookie,body:{...entry,action:"enter"}});
    assert.equal(data.entry.status,"confirmed");
    entryCookies.set(data.entry.id,cookie);
  }
  if(inlineTrial){
    const calls="/api/event-studio/court-calls?event="+event.id+"&lang=zh-Hans";
    await request(calls,{status:401});
    await request(calls,{cookie:firstPlayer,status:404});
    await request(calls,{cookie:host.cookie,body:{action:"dispatch"},status:405});
    const {data:review}=await request(calls,{cookie:host.cookie});
    assert.ok(["noSchedule","notPublished"].includes(review.status));
    assert.deepEqual(review.ready,[]);
  }
  // Expire only the isolated fixture's registration without changing the event date.
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",event.id,division.id);
  const runApi="/api/event-studio/run";
  const runArgs={...params,entrantKind:"singles"};
  let run=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
  const guidance=async()=>(await request(runApi+"?"+new URLSearchParams({event:event.id,view:"pilot-guide"}),{cookie:host.cookie,status:managed?200:404})).data.progress;
  if(managed)assert.equal((await guidance()).locked,false);
  else await guidance();
  async function act(action,fields={}){
    const {data}=await request(runApi,{cookie:host.cookie,body:{...runArgs,revision:run.revision,action,...fields}});
    run=data.run;
  }
  await act("check-in",{ids:run.candidates.map(c=>c.id)});
  await act("lock",{poolCount});
  if(inlineTrial){
    const plan=defaultPlan(run.eventDate);
    plan.courts[0].name="Centre Show Court";
    plan.courts[1].name="Riverside East";
    plan.windows=plan.windows.filter(window=>window.court==="court-1").map(window=>({...window,end:1380}));
    await request("/api/event-studio/schedule",{cookie:host.cookie,body:{event:event.id,revision:0,book:{plans:[plan]}}});
    const {chromium}=await import("playwright");
    const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
    try{
      const page=await browser.newPage({viewport:{width:390,height:850}});
      const split=host.cookie.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:host.cookie.slice(0,split),value:host.cookie.slice(split+1),secure:true,httpOnly:true}]);
      const commands=[];
      page.on("request",req=>{
        if(req.method()==="POST"&&new URL(req.url()).pathname===runApi)commands.push(req.postDataJSON());
      });
      const openDraw=async()=>{
        await page.goto(base+"/event-studio?"+new URLSearchParams({event:event.id,step:"live"}));
        await page.getByLabel("View",{exact:true}).selectOption("draw");
      };
      await openDraw();
      const board=page.getByRole("region",{name:"Pool assignments"});
      const pool=(name)=>board.getByRole("region",{name:"Pool "+name,exact:true});
      const names=group=>pool(group).getByRole("listitem").count();
      await pool("D").waitFor();
      assert.equal(await page.getByRole("button",{name:/^(Refresh division data|Reload division)$/}).count(),0);
      assert.deepEqual((await Promise.all(["A","B","C","D"].map(names))).sort(),[3,3,3,4]);
      const source=pool("A").getByRole("button",{name:/^Move /}).first();
      const moved=await source.getAttribute("aria-label");
      await source.click();
      await board.getByRole("button",{name:"Move to Pool B",exact:true}).click();
      const inB=pool("B").getByRole("button",{name:moved,exact:true});
      await inB.click();
      await board.getByLabel("Destination pool").selectOption({label:"Pool C"});
      const swapped=await pool("C").getByRole("button",{name:/^Move /}).first().getAttribute("aria-label");
      await board.getByLabel("Swap with").selectOption({label:swapped.slice(5)});
      await board.getByRole("button",{name:"Swap places",exact:true}).click();
      await pool("B").getByRole("button",{name:swapped,exact:true}).waitFor();
      assert.equal(commands.length,0);
      await board.getByRole("button",{name:"Save draw changes",exact:true}).click();
      await page.getByRole("status").filter({hasText:"Groups updated."}).waitFor();
      assert.deepEqual(commands.map(command=>command.action),["edit-groups"]);
      await openDraw();
      await pool("C").getByRole("button",{name:moved,exact:true}).waitFor();
      await pool("B").getByRole("button",{name:swapped,exact:true}).waitFor();
      assert.equal(await board.getByRole("listitem").count(),13);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.getByRole("button",{name:"Open court board",exact:true}).click();
      await page.getByRole("button",{name:"Suggest a schedule",exact:true}).click();
      const review=page.getByRole("region",{name:"Recommended bookings"});
      await review.getByText(/Centre Show Court/).first().waitFor();
      assert.ok(!(await review.innerText()).includes("Riverside East"));
      const inspected=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
      assert.ok(inspected.state.matches.every(match=>!match.court));
      await page.getByRole("button",{name:"Confirm schedule",exact:true}).click();
      await page.getByRole("status").filter({hasText:/Saved [0-9]+ court bookings/}).waitFor();
      assert.ok((await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run.state.matches.every(match=>match.courtId==="court-1"));
      console.log("Live Draw: all 13 entries visible, moved and swapped. Saved venue court assigned from preview, with closed court excluded.");
    }finally{await browser.close();}
    run=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
    assert.equal(run.state.pools.advance,1);
    assert.equal(run.state.matches[0].gameRules.target,15);
  }
  if(managed&&!inlineTrial)assert.equal((await guidance()).missingCourts,poolCount===2?2:3);
  if(poolCount===2&&!scoringTrial){
    assert.deepEqual(run.state.pools.groups.map(pool=>pool.length),[2,2]);
    if(base&&process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER==="1"){
      const {chromium}=await import("playwright");
      const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
      try{
        const page=await browser.newPage({viewport:{width:390,height:850}});
        const split=host.cookie.indexOf("=");
        await page.context().addCookies([{url:"https://localhost",name:host.cookie.slice(0,split),value:host.cookie.slice(split+1),secure:true,httpOnly:true}]);
        await page.goto(base+"/event-studio?"+new URLSearchParams({event:event.id,step:"live"}));
        await page.getByLabel("View",{exact:true}).selectOption("draw");
        const panel=page.getByRole("region",{name:"Pool assignments",exact:true});
        const poolA=panel.getByRole("region",{name:"Pool A",exact:true});
        await poolA.getByRole("button",{name:/^Move /}).first().click();
        await panel.getByText("Swap to keep both pools within their size limits.",{exact:true}).waitFor();
        assert.equal(await panel.getByRole("button",{name:"Move to Pool B",exact:true}).isEnabled(),false);
        await panel.getByLabel("Swap with").selectOption({index:1});
        await panel.getByRole("button",{name:"Swap places",exact:true}).click();
        await panel.getByRole("status").filter({hasText:/swapped pools/}).waitFor();
        await panel.getByLabel("Number of pools").selectOption("1");
        await panel.getByRole("status").filter({hasText:/Preview · 4/}).waitFor();
        assert.equal(await panel.getByRole("button",{name:/^Move /}).count(),0);
        await panel.locator("summary").filter({hasText:"Points and countback"}).click();
        await panel.getByLabel("Points for a win").selectOption("4");
        await panel.getByLabel("Points for a loss").selectOption("1");
        await panel.getByLabel("When pool points are tied").selectOption("head-to-head");
        await panel.getByText("9 pool points",{exact:true}).waitFor();
        await panel.getByText("A places first on head-to-head.",{exact:true}).waitFor();
        assert.equal(await panel.getByRole("button",{name:"Save draw changes",exact:true}).isEnabled(),true);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        const unmodified=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
        assert.equal(unmodified.state.pools.groups.length,2);
        await panel.getByRole("button",{name:"Save draw changes",exact:true}).click();
        await page.getByRole("status").filter({hasText:"Groups updated."}).waitFor();
        run=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
      }finally{await browser.close();}
    }else{
      await act("edit-groups",{basis:run.revision,groups:[["0","1","2","3"]],poolScoring:{mode:"league",win:4,loss:1,countback:"head-to-head"}});
    }
    assert.equal(run.state.matches.length,6);
    assert.deepEqual(run.state.scoring,{mode:"league",win:4,loss:1,countback:"head-to-head"});
    await act("edit-groups",{basis:run.revision,groups:[["0","2"],["1","3"]]});
    assert.deepEqual(run.state.pools.groups,[[0,2],[1,3]]);
    assert.equal(run.state.matches.length,2);
  }
  if(scoringTrial){
    assert.ok(["127.0.0.1","localhost"].includes(new URL(base).hostname));
    assert.equal(event.draft.title,"Flexible Scoring Trial");
    const refresh=async()=>{run=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;};
    const [first,second]=run.state.matches;
    const {verifyFlexibleScoringBrowser}=await import("./guided-pilot-browser.mjs");
    await verifyFlexibleScoringBrowser({base,host,event,stage:"exception"});
    await refresh();
    const played=run.state.matches.find(m=>m.id===first.id);
    assert.deepEqual(played.outcome,{kind:"score",a:5,b:21});
    assert.equal(played.gameRules.target,21);
    assert.equal(run.state.matches.find(m=>m.id===second.id).gameRules,undefined);
    const audit=await query("SELECT actor_account_id,detail_json FROM wpu_tournament_run_audit WHERE event_id=? AND division_id=? AND action='score'",event.id,division.id);
    assert.ok(audit[0].actor_account_id);
    const saved=JSON.parse(audit[0].detail_json).scoreException;
    assert.equal(saved.previous.rules.target,11);
    assert.equal(saved.effective.rules.target,21);
    assert.equal(saved.reason,"The desk agreed to rally to 21.");
    const formats={pool:3,knockout:1,thirdPlace:true,rules:{pool:{mode:"rally",target:21,margin:2}},rounds:{
      "2":{bestOf:3,settings:{mode:"rally",target:21,margin:2}},
      "third-place":{bestOf:1,settings:{mode:"side-out",target:15,margin:2}},
    }};
    const deskPath="/api/event-studio";
    const draft={...updated.draft,divisions:[{...division,matchFormats:formats}]};
    const {data:{event:pending}}=await request(deskPath,{cookie:host.cookie,body:{action:"save",id:event.id,revision:updated.revision,draft}});
    await refresh();
    assert.deepEqual(run.draftMatchFormats,formats);
    assert.equal(run.state.matches.find(m=>m.id===second.id).bestOf,1);
    const {data:{scoring}}=await request(deskPath,{cookie:host.cookie,body:{action:"save",id:event.id,revision:pending.revision,draft,scoringDivision:division.id}});
    assert.equal(scoring.status,"applied");
    await refresh();
    assert.deepEqual(run.state.matches.find(m=>m.id===first.id),played);
    assert.equal(run.state.matches.find(m=>m.id===second.id).bestOf,3);
    assert.equal(run.state.matches.find(m=>m.id===second.id).gameRules.target,21);
    await verifyFlexibleScoringBrowser({base,host,event,stage:"series"});
    await refresh();
    assert.deepEqual(run.state.matches.find(m=>m.id===first.id),played);
    assert.deepEqual(run.state.matches.find(m=>m.id===second.id).outcome,{kind:"series",games:[[21,8],[12,21],[21,9]]});
    await act("lock-knockout",{confirmed:true,mode:"random"});
    await act("schedule",{stage:"knockout",start:"09:00",minutes:25,courts:["Court 1"]});
    for(const match of run.state.matches.filter(m=>m.stage==="knockout"&&m.round===1))
      await act("score",{match:match.id,outcome:{kind:"score",a:11,b:6},completedResult:true});
    const bronze=run.state.matches.find(m=>m.placement==="third-place");
    const final=run.state.matches.find(m=>m.stage==="knockout"&&!m.placement&&m.round===2);
    const semis=run.state.matches.filter(m=>m.stage==="knockout"&&m.round===1);
    assert.deepEqual([bronze.a,bronze.b],semis.map(m=>m.b));
    assert.deepEqual([final.a,final.b],semis.map(m=>m.a));
    assert.equal(bronze.gameRules.target,15);
    assert.equal(final.gameRules.target,21);
    assert.equal(final.bestOf,3);
    const {cookie:referee}=await signIn("flex-referee","Scoring Trial Referee",97);
    const [official]=await query("SELECT p.public_player_code AS code FROM wpu_player_profiles p JOIN wpu_accounts a ON a.person_id=p.person_id JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?","flex-referee@solo.wpu.test");
    await act("official-assign",{match:final.id,playerCode:official.code});
    const officialMatch=(await request("/api/event-studio/official",{cookie:referee})).data.fixtures.find(m=>m.event===event.id&&m.id===final.id);
    assert.equal(officialMatch.format,3);
    assert.equal(officialMatch.gameRules.target,21);
    await act("official-assign",{match:final.id,playerCode:""});
    await act("score",{match:bronze.id,outcome:{kind:"score",a:15,b:4},completedResult:true});
    await act("score",{match:final.id,outcome:{kind:"series",games:[[21,4],[21,6]]},completedResult:true});
    assert.ok(run.state.matches.every(m=>m.completedResult));
    await act("publish",{confirmed:true});
    const results=(await request("/events/"+event.slug+"/results/"+division.id)).data;
    assert.match(results,/Third-place playoff/);
    assert.match(results,/wp-results-podium/);
    assert.match(results,/Fourth place/);
    const exported=(await request(runApi+"?"+new URLSearchParams({...runArgs,view:"export",file:"csv"}),{cookie:host.cookie})).data;
    assert.match(exported,/Third-place playoff/);
    console.log("Flexible scoring: match-only 5–21, frozen rules, live standings, three-game series, bronze, final, referee format and published export verified.");
    return;
  }
  if(resultTrial){
    const first=run.state.matches[0];
    const score={...runArgs,action:"score",revision:run.revision,match:first.id,outcome:{kind:"score",a:11,b:7}};
    await request(runApi,{cookie:host.cookie,body:score,status:409});
    await request(runApi,{cookie:host.cookie,body:{...score,completedResult:true},status:409});
    const {verifyCompletedResultBrowser}=await import("./guided-pilot-browser.mjs");
    await verifyCompletedResultBrowser({base,host,event});
    run=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
    const recorded=run.state.matches.find(m=>m.id===first.id);
    assert.equal(recorded.completedResult,true);
    assert.equal(recorded.court,undefined);
    assert.equal(recorded.startedAt,undefined);
    const launch=async()=>(await request(runApi+"?"+new URLSearchParams({event:event.id,view:"launch"}),{cookie:host.cookie})).data.readiness;
    assert.equal((await launch()).active,false);
    await act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]});
    assert.equal(run.state.matches.find(m=>m.id===first.id).court,undefined);
    const scheduled=run.state.matches.find(m=>m.id!==first.id);
    assert.equal(scheduled.court,"Court 1");
    await request(runApi,{cookie:host.cookie,status:409,body:{...runArgs,revision:run.revision,action:"start-match",match:scheduled.id}});
    const {basis}=await launch();
    await request(runApi,{cookie:host.cookie,body:{action:"save-rehearsal",event:event.id,basis,steps:["draw","courts","score"]}});
    const review=await launch();
    await request(runApi,{cookie:host.cookie,body:{action:"confirm-launch",event:event.id,basis:review.basis,launchBasis:review.launchBasis,confirmed:true}});
    await act("start-match",{match:scheduled.id});
    await act("score",{match:scheduled.id,outcome:{kind:"score",a:11,b:6}});
    await act("publish",{confirmed:true});
    assert.equal(run.publishedRevision,run.revision);
    const {data:{closeout}}=await request(runApi+"?"+new URLSearchParams({event:event.id,view:"event-closeout"}),{cookie:host.cookie});
    assert.equal(closeout.status,"ready");
    console.log("A completed result kept its empty court, then a scheduled match ran through Go Live and both were published.");
    return;
  }
  const eventDayBrowser=base&&managed&&!inlineTrial&&process.env.WPU_QA_EVENT_DAY_BROWSER==="1"?(await import("./guided-pilot-browser.mjs")).verifyEventDayOverview:undefined;
  await eventDayBrowser?.({base,host,event,ready:false});
  const scheduleApi="/api/event-studio/schedule";
  const preview=async()=>(await request(scheduleApi+"?view=publication&event="+event.id,{cookie:host.cookie})).data;
  const staged=!managed&&(await preview()).stage==="private";
  if(staged&&!inlineTrial){
    const before=await preview();
    assert.equal(before.revision,0,"event page published before first venue save");
    await request(scheduleApi,{cookie:host.cookie,body:{event:event.id,revision:0,book:{plans:[defaultPlan(run.eventDate)]}}});
    assert.equal((await preview()).stage,"private");
  }
  if(callPilot){
    const p=await preview();
    if(p.revision===0)await request(scheduleApi,{cookie:host.cookie,body:{event:event.id,revision:0,book:{plans:[defaultPlan(run.eventDate)]}}});
  }
  if(!inlineTrial)await act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]});
  if(callPilot){
    const p=await preview();
    await request(scheduleApi,{cookie:host.cookie,body:{event:event.id,action:"publish-fixtures",revision:p.revision,eventRevision:p.eventRevision,publishedRevision:p.publishedRevision,basis:p.basis,confirmed:true}});
  }
  if(staged){
    const privateBoard=await preview();
    assert.ok(privateBoard.fixtures.length>0);
    const publicPage=async()=>(await request("/events/"+event.slug+"?view=courts")).data;
    assert.match(await publicPage(),/Confirmed match times will appear here/);
    assert.doesNotMatch(await publicPage(),/Find scheduled matches/);
    assert.deepEqual((await request("/events/"+event.slug+"/display/feed?lang=en")).data.matches,[],"Private schedule cannot leak through display feed");
    const publish=(p,action,extra={},status=200)=>request(scheduleApi,{cookie:host.cookie,status,body:{
      event:event.id,action,revision:p.revision,eventRevision:p.eventRevision,publishedRevision:p.publishedRevision,basis:p.basis,confirmed:true,...extra}});
    await publish(privateBoard,"publish-programme",{confirmed:false},400);
    await publish(privateBoard,"publish-programme",{eventRevision:privateBoard.eventRevision+1},409);
    await publish(privateBoard,"publish-programme");
    assert.match(await publicPage(),/Provisional programme/);
    assert.doesNotMatch(await publicPage(),/Find scheduled matches/);
    const programme=await preview();
    await publish(programme,"publish-fixtures",{basis:"stale"},409);
    await publish(programme,"publish-fixtures");
    assert.equal((await preview()).stage,"fixtures");
    assert.match(await publicPage(),/Find scheduled matches/);
    console.log("Publication-first schedule: private booking, explicit programme, stale/confirmation rejection and detailed release verified.");
  }
  if(managed){
    assert.equal((await guidance()).rehearsal,"pending");
    const launchUrl=runApi+"?"+new URLSearchParams({event:event.id,view:"launch"});
    const launch=async()=>(await request(launchUrl,{cookie:host.cookie})).data.readiness;
    const {basis}=await launch();
    await request(runApi,{cookie:host.cookie,body:{action:"save-rehearsal",event:event.id,basis,steps:["draw","courts","score"]}});
    const review=await launch();
    assert.equal((await guidance()).rehearsal,"complete");
    await request(runApi,{cookie:host.cookie,body:{action:"confirm-launch",event:event.id,basis:review.basis,launchBasis:review.launchBasis,confirmed:true}});
    assert.equal((await guidance()).live,true);
    await eventDayBrowser?.({base,host,event,ready:true});
  }

  const [fixture]=run.state.matches;
  const referee=(await signIn("host-referee","First Event Referee",72)).cookie;
  const [reporter]=await query(`SELECT public_player_code AS code FROM wpu_player_profiles p
    JOIN wpu_accounts a ON a.person_id=p.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
    WHERE e.email_normalized='host-referee@solo.wpu.test'`);
  if(!managed)globalThis[Symbol.for("__cloudflare-context__")].env.WPU_REFEREE_RALLY_EVENT_ID=event.id;
  await act("official-assign",{match:fixture.id,playerCode:reporter.code});
  const officialApi="/api/event-studio/official",device=randomUUID();
  let assigned=(await request(officialApi,{cookie:referee})).data.fixtures.find(match=>match.event===event.id&&match.id===fixture.id);
  async function send(action,extra={}){
    const {data}=await request(officialApi,{cookie:referee,body:{...params,action,match:fixture.id,device,
      revision:assigned.revision,boardRevision:assigned.rally?.revision,receipt:randomUUID(),...extra}});
    assigned=data.match;
  }
  // Move only the isolated scenario's clock to the scheduled venue-local opening.
  let integrationCamera;
  const RealDate=globalThis.Date;
  class EventDate extends RealDate{constructor(...args){super(...(args.length?args:[fields.date+(callPilot?"T09:00:00+08:00":"T09:15:00+08:00")]));}}
  globalThis.Date=EventDate;
  try{
    if(callPilot){
      const api="/api/event-studio/call-pilot",playerApi="/api/passport/calls",url=api+"?event="+event.id;
      const code=matchReference(event.slug,division.id,fixture.id);
      const a=entryCookies.get(run.state.pairs[fixture.a].id),b=entryCookies.get(run.state.pairs[fixture.b].id);
      assert.ok(a&&b);
      await request(url,{status:401});
      assert.equal((await request(url,{cookie:a})).data.enabled,false);
      await request(api,{cookie:a,status:404,body:{event:event.id,code}});
      const {data:review}=await request(url,{cookie:host.cookie});
      assert.equal(review.enabled,true);
      assert.ok(review.ready.some(c=>c.code===code),JSON.stringify(review));
      const issue=()=>request(api,{cookie:host.cookie,body:{event:event.id,code}});
      const pair=await Promise.all([issue(),issue()]);
      assert.equal(pair.filter(r=>r.data.issued).length,1);
      const {data:board}=await request("/events/"+event.slug+"/display/feed?lang=zh-Hans");
      const call=board.calls.find(c=>c.code===code);assert.ok(call);
      assert.equal((await request(playerApi,{cookie:a})).data.calls.find(c=>c.code===code).id,call.id);
      assert.equal((await request(playerApi,{cookie:b})).data.calls.find(c=>c.code===code).id,call.id);
      assert.equal((await request(playerApi,{cookie:referee})).data.calls.length,0);
      await request(playerApi,{cookie:referee,status:404,body:{id:call.id}});
      for(let i=0;i<2;i++)await request(playerApi,{cookie:a,body:{id:call.id}});
      assert.equal((await request(playerApi,{cookie:a})).data.calls.find(c=>c.id===call.id).acknowledged,true);
      assert.equal((await request(playerApi,{cookie:b})).data.calls.find(c=>c.id===call.id).acknowledged,false);
      assert.equal((await request(url,{cookie:host.cookie})).data.calls.find(c=>c.id===call.id).ackCount,1);
      assert.doesNotMatch(JSON.stringify(board.calls),/recipient|issuer|account|person|fixture_id/);
      if(process.env.WPU_QA_EVENT_MEDIA==="1"){
        const mediaApi="/api/event-studio/media-coverage",watch="/events/"+event.slug+"/watch/feed?lang=zh-Hans";
        await request(mediaApi+"?event="+event.id,{cookie:a,status:404});
        const {data:media}=await request(mediaApi+"?event="+event.id,{cookie:host.cookie});
        if(process.env.WPU_QA_EVENT_REPLAY==="1"){
          const replay="/api/event-studio/replays",draft={event:event.id,code,revision:0,scheduleRevision:media.scheduleRevision,url:"https://www.twitch.tv/videos/123456",published:true,rightsConfirmed:true};
          await request(replay,{cookie:host.cookie,status:409,body:draft});
          await request("/events/"+event.slug+"/replays?lang=en",{status:404});
        }
        const court=media.courts.find(c=>c.name===call.court);assert.ok(court);
        const setup={event:event.id,court:court.id,revision:court.revision,scheduleRevision:media.scheduleRevision,url:"https://youtu.be/ZZZZZZZZZZZ",published:true,rightsConfirmed:true};
        await request(mediaApi,{cookie:host.cookie,status:400,body:{...setup,rightsConfirmed:false}});
        await request(mediaApi,{cookie:host.cookie,status:400,body:{...setup,url:"https://youtu.be/ZZZZZZZZZZZ?token=secret"}});
        await request(mediaApi,{cookie:a,status:404,body:setup});
        await request(watch,{status:404});
        await request(mediaApi,{cookie:host.cookie,body:setup});
        await request(mediaApi,{cookie:host.cookie,status:409,body:setup});
        const {data:coverage}=await request(watch);
        assert.equal(coverage.locale,"zh-Hans");
        assert.ok(coverage.courts.some(c=>c.court===call.court&&c.matches.some(m=>m.code===code)));
        assert.doesNotMatch(JSON.stringify(coverage),/actor_account|court_id|token=|receipt/);
        assert.match((await request("/events/"+event.slug+"/watch?lang=zh-Hans")).data,/观看比赛/);
        if(base&&process.env.WPU_QA_EVENT_CALL_BROWSER==="1"){
          const {chromium}=await import("playwright");
          const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
          try{for(const [width,lang] of [[390,"zh-Hans"],[1440,"en"]]){
           const page=await browser.newPage({viewport:{width,height:850}});
           await page.goto(base+"/events/"+event.slug+"/watch?lang="+lang,{waitUntil:"domcontentloaded"});
           const stream=page.getByRole("link",{name:lang==="zh-Hans"?/打开直播/:/Open stream/});
           await stream.waitFor({timeout:30000});
           assert.equal(await stream.getAttribute("href"),"https://www.youtube.com/watch?v=ZZZZZZZZZZZ");
           assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
           await page.close();
          }}finally{await browser.close();}
        }
        integrationCamera={mediaApi,watch,setup};
      }
      if(base&&process.env.WPU_QA_EVENT_CALL_BROWSER==="1"){
        const {chromium}=await import("playwright");
        const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
        try{
          for(const [width,lang] of [[390,"zh-Hans"],[1440,"en"]]){
            const ctx=await browser.newContext({viewport:{width,height:850}});
            const split=b.indexOf("=");
            await ctx.addCookies([{url:"https://localhost",name:b.slice(0,split),value:b.slice(split+1),secure:true,httpOnly:true}]);
            await ctx.addInitScript(l=>{localStorage.setItem("waypoint.locale.world-pickleball-union",l);},lang);
            const page=await ctx.newPage();
            const zh=lang==="zh-Hans",heading=zh?"球员护照":"Player Passport";
            const mutations=[];
            page.on("request",r=>{if(new URL(r.url()).pathname.startsWith("/api/passport")&&!["GET","HEAD"].includes(r.method()))mutations.push(r.method());});
            await page.goto(base+"/passport");
            await page.getByRole("heading",{name:heading,exact:true}).waitFor({timeout:30000});
            const updates=page.getByRole("link",{name:zh?/我的消息/:/My updates/});
            await updates.waitFor({timeout:30000});
            const unread=(await request("/api/passport/inbox",{cookie:b})).data.unread;
            if(unread>0)await updates.locator("[data-unread-count="+JSON.stringify(String(unread))+"]").waitFor({timeout:20000});
            const edit=page.getByRole("button",{name:zh?"编辑资料":"Edit profile",exact:true});
            await edit.click();
            await page.getByRole("button",{name:zh?"保存更改":"Save changes",exact:true}).waitFor();
            assert.equal(await page.getByRole("button",{name:zh?"保存更改":"Save changes",exact:true}).isDisabled(),true);
            await page.getByRole("button",{name:zh?"取消":"Cancel",exact:true}).click();
            if(zh)assert.doesNotMatch(await page.locator(".pp-shell").innerText(),/\b(Player Passport|My profile|Edit profile|Privacy & account|Competition history|Sign out)\b/);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
            await updates.click();
            const card=page.locator("[data-call-id="+JSON.stringify(call.id)+"]");
            await card.waitFor({timeout:30000});
            assert.match(await card.innerText(),lang==="zh-Hans"?/确认收到/:/Acknowledge/);
            assert.deepEqual(mutations,[],"Viewing Passport and messages must not write private or sporting records.");
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
            await page.goto(base+"/events/"+event.slug+"/display?lang="+lang);
            const venue=page.locator("[data-call-id="+JSON.stringify(call.id)+"]");
            await venue.waitFor({timeout:30000});
            assert.match(await venue.innerText(),lang==="zh-Hans"?/请前往球场/:/report to court/);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
            await ctx.close();
          }
        }finally{await browser.close();}
      }
      console.log("Visual court call: real fixture, one atomic claim, two player accounts, private acknowledgment, venue board parity.");
    }
    await send("start-match");
    if(callPilot){
      assert.deepEqual((await request("/events/"+event.slug+"/display/feed?lang=en")).data.calls,[]);
      const [id]=await query("SELECT id FROM wpu_event_call_notices WHERE event_id=?",event.id);
      await request("/api/passport/calls",{cookie:entryCookies.get(run.state.pairs[fixture.a].id),status:404,body:{id:id.id}});
    }
    await send("rally-claim");
    await send("rally-edit",{rally:{type:"game",serve:"a",a:0,b:0}});
    if(inlineTrial){
      assert.equal(assigned.gameRules.mode,"rally");
      await send("rally-edit",{rally:{type:"rally",winner:"b"}});
      assert.deepEqual(assigned.rally.board.score,[0,1]);
      await send("rally-edit",{rally:{type:"undo"}});
      assert.deepEqual(assigned.rally.board.score,[0,0]);
    }
    await send("rally-edit",{rally:{type:"rally",winner:"a"}});
    if(poolCount===2){
      const current=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
      const {data}=await request(runApi,{cookie:host.cookie,status:409,body:{...runArgs,revision:current.revision,basis:current.revision,
        action:"edit-groups",groups:[["0","1","2","3"]]}});
      assert.match(data.error,/first score/);
    }
    const live=(await request("/events/"+event.slug+"?view=courts")).data;
    assert.match(live,/Live score[^<]*1–0/);
    assert.match(live,/class="wpu-public-court"/,"Spectator display uses court cards");
    assert.match(live,/data-status="In play"/,"Current court state is explicit");
    assert.doesNotMatch(live,/First Event Referee|Test Entrant 1/);
    assert.match(live,/Find a match/,"Published schedule has a direct find action");
    const liveCode=matchReference(event.slug,division.id,fixture.id);
    const liveFeed=async(lang="en")=>(await request("/events/"+event.slug+"/display/feed?lang="+lang)).data;
    const feed=await liveFeed();
    assert.equal(feed.version,1);
    assert.deepEqual(feed.matches.find(m=>m.code===liveCode)?.score,[1,0]);
    assert.doesNotMatch(JSON.stringify(feed),/First Event Referee|Test Entrant 1|personalMatchCode|pointRecorded|device|receipt/);
    const chinese=await liveFeed("zh-Hans");
    assert.equal(chinese.locale,"zh-Hans");
    assert.deepEqual(chinese.matches.find(m=>m.code===liveCode)?.score,[1,0]);
    if(callPilot&&integrationCamera){
      // Same native match, still covered by its physical court camera when the
      // independently authenticated referee records the first point.
      const {projectDisplayV1}=await import("../packages/waypoint-public-sdk/index.mjs");
      for(const [lang,raw] of [["en",feed],["zh-Hans",chinese]]){
        const projection=projectDisplayV1(raw,{slug:event.slug,locale:lang});
        const sdkMatch=projection.matches.find(m=>m.code===liveCode);
        assert.deepEqual(sdkMatch?.score,[1,0]);
        assert.equal(sdkMatch.status,"playing");
        assert.deepEqual(projection.calls,[]);
        const {data:watchFeed}=await request("/events/"+event.slug+"/watch/feed?lang="+lang);
        assert.equal(watchFeed.locale,lang);
        const cameraMatch=watchFeed.courts.flatMap(c=>c.matches).find(m=>m.code===liveCode);
        assert.deepEqual(cameraMatch?.score,sdkMatch.score);
        assert.equal(cameraMatch.court,sdkMatch.court);
        assert.equal(cameraMatch.status,sdkMatch.status);
        assert.doesNotMatch(JSON.stringify(watchFeed),/personalMatchCode|pointRecorded|device|receipt|actor_account/);
      }
      const {mediaApi,watch,setup}=integrationCamera;
      const {data:desk}=await request(mediaApi+"?event="+event.id,{cookie:host.cookie});
      const camera=desk.courts.find(c=>c.id===setup.court);
      assert.ok(camera?.published);
      await request(mediaApi,{cookie:host.cookie,body:{...setup,revision:camera.revision,scheduleRevision:desk.scheduleRevision,published:false}});
      await request(watch,{status:404});
      console.log("First integration: actual native referee point agrees across venue board, bilingual camera-linked feed and standalone SDK; camera rights, stale revision rejection and withdrawal verified.");
    }
    await request("/events/no-such-fictional-event/display/feed?lang=en",{status:404});
    if(base&&inlineTrial){
      const {chromium}=await import("playwright");
      const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
      try{
        await (await import("./court-call-rehearsal-browser.mjs")).verifyCourtCallRehearsal(browser,base);
        const publicPage=await browser.newPage({viewport:{width:390,height:850}});
        publicPage.setDefaultTimeout(14000);
        const route="/events/"+event.slug;
        await publicPage.goto(base+route+"?view=courts");
        const find=publicPage.getByRole("searchbox",{name:"Find a match",exact:true});
        const schedule=publicPage.getByRole("region",{name:"Venue court board",exact:true});
        const search=publicPage.getByRole("search",{name:"Find scheduled matches",exact:true});
        const code=matchReference(event.slug,division.id,fixture.id);
        await publicPage.getByRole("button",{name:/^Live matches /}).click();
        assert.equal(await publicPage.getByRole("button",{name:/^Live matches /}).getAttribute("aria-pressed"),"true");
        assert.equal(await schedule.locator(".wpu-match-times li").count(),1);
        await find.fill(code.toLowerCase());
        await schedule.getByText("1 matching match",{exact:true}).waitFor();
        const result=schedule.locator(".wpu-match-times li");
        assert.equal(await result.count(),1,"Exact public match code finds a single booking");
        await result.getByText(code,{exact:true}).waitFor();
        await result.getByText("Live score 1–0 · Not a result",{exact:true}).waitFor();
        for(const width of [320,390,1440]){
          await publicPage.setViewportSize({width,height:850});
          const geometry=await search.evaluate(el=>({fits:el.scrollWidth<=el.clientWidth+1,
            targets:[...el.querySelectorAll("input,select,button")].every(e=>{const b=e.getBoundingClientRect();return b.height>=44&&b.left>=-1&&b.right<=innerWidth+1;})}));
          assert.ok(geometry.fits&&geometry.targets,"Search fits "+width+"px: "+JSON.stringify(geometry));
          assert.ok(await publicPage.locator(".wpe-match-filters").evaluate(el=>el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll("button")].every(b=>b.getBoundingClientRect().height>=44)),"Status filters fit "+width+"px");
        }
        await publicPage.setViewportSize({width:390,height:850});
        await Promise.all([
          publicPage.waitForResponse(r=>new URL(r.url()).pathname===route&&r.request().method()==="GET"),
          schedule.getByRole("button",{name:"Refresh schedule",exact:true}).click()
        ]);
        await schedule.getByRole("button",{name:"Refresh schedule",exact:true}).waitFor();
        assert.equal(await find.inputValue(),code.toLowerCase(),"Refresh preserves the spectator's search");
        await find.fill("First Event Referee");
        await schedule.getByText(/No matches found/).waitFor();
        await find.fill("Test Entrant 1");
        await schedule.getByText(/No matches found/).waitFor();
        assert.equal(await result.count(),0);
        await search.getByRole("button",{name:"Clear filters",exact:true}).click();
        await schedule.getByText("Up next",{exact:true}).first().waitFor();
        assert.equal(await find.inputValue(),"");
        assert.equal(await find.evaluate(el=>document.activeElement===el),true,"Clear returns keyboard focus to Find a match");
        await publicPage.goto(base+route+"#match-day");
        await publicPage.getByRole("searchbox",{name:"Find a match",exact:true}).fill(code);
        await publicPage.getByText("1 matching match",{exact:true}).waitFor();
        await publicPage.getByText("Play underway",{exact:true}).waitFor();
        await publicPage.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        await publicPage.getByText("比赛正在进行",{exact:true}).waitFor();
        await publicPage.getByRole("button",{name:/^进行中的比赛 /}).waitFor();
        assert.equal(await publicPage.getByRole("button",{name:/^Live matches /}).count(),0);
        for(const width of [390,1440]){
          await publicPage.setViewportSize({width,height:850});
          assert.ok(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        }
        console.log("Public match search: exact code, current live score, hidden identity exclusion, refresh, clear and 320/390/1440px controls verified.");
        // The dedicated screen and scoreboard overlay run from the same API,
        // not from a separate simulated or editable scoring system.
        const display=route+"/display?lang=en";
        await publicPage.goto(base+display);
        await publicPage.getByText("Venue display",{exact:true}).waitFor();
        const board=publicPage.locator(".wp-screen-match").filter({hasText:code});
        await board.locator('[data-score-side="0"]').filter({hasText:/^1$/}).waitFor();
        for(const width of [320,390,1440]){
          await publicPage.setViewportSize({width,height:850});
          assert.ok(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Venue display fits "+width);
        }
        const overlayLink=await publicPage.getByRole("link",{name:"Open score overlay",exact:true}).first().getAttribute("href");
        assert.ok(overlayLink?.includes("match="));
        const overlay=await browser.newPage({viewport:{width:390,height:400}});
        await overlay.goto(base+overlayLink);
        await overlay.locator('[data-score-side="0"]').filter({hasText:/^1$/}).waitFor();
        await send("rally-edit",{rally:{type:"rally",winner:"a"}});
        await board.locator('[data-score-side="0"]').filter({hasText:/^2$/}).waitFor({timeout:20000});
        await overlay.locator('[data-score-side="0"]').filter({hasText:/^2$/}).waitFor({timeout:20000});
        await send("rally-edit",{rally:{type:"undo"}});
        await overlay.locator('[data-score-side="0"]').filter({hasText:/^1$/}).waitFor({timeout:20000});
        await overlay.goto(base+display+"&mode=overlay&match=NOT-A-PUBLISHED-MATCH");
        await overlay.getByText("No live match selected.",{exact:true}).waitFor();
        assert.equal(await overlay.locator("[data-score-side]").count(),0);
        await overlay.close();
        await publicPage.getByLabel("Display language",{exact:true}).selectOption("zh-Hans");
        await publicPage.getByText("赛场大屏",{exact:true}).waitFor();
        await publicPage.getByText("实时比分 · 尚未核实为赛果",{exact:true}).waitFor();
        assert.equal(await publicPage.getByText("Live score · Not a verified result",{exact:true}).count(),0);
        await publicPage.route("**/display/feed?*",r=>r.abort());
        await publicPage.getByRole("button",{name:"立即刷新",exact:true}).click();
        await publicPage.locator(".wp-screen-status").getByText("连接中断。重新连接前暂不显示比分。",{exact:true}).waitFor();
        await board.locator('[data-score-side="0"]').filter({hasText:/^–$/}).waitFor();
        await publicPage.unroute("**/display/feed?*");
        await publicPage.getByRole("button",{name:"立即刷新",exact:true}).click();
        await board.locator('[data-score-side="0"]').filter({hasText:/^1$/}).waitFor();
        console.log("Dedicated phone/desktop screen, actual referee point propagation, overlay exact-match safety, Mandarin and disconnected recovery verified.");
      }finally{await browser.close();}
    }

    for(let n=0;n<(inlineTrial?14:10);n++)await send("rally-edit",{rally:{type:"rally",winner:"a"}});
    await send("rally-submit");
    run=(await request(runApi+"?"+new URLSearchParams(runArgs),{cookie:host.cookie})).data.run;
    await act("score",{match:fixture.id,officialReceipt:run.state.matches.find(m=>m.id===fixture.id).officialReport.id});
    assert.equal((await liveFeed()).matches.find(m=>m.code===liveCode)?.score,undefined,"Verified sporting finish is not a second live result");
    assert.match((await request("/events/"+event.slug+"?view=courts")).data,/09:00/);
    for(const m of run.state.matches.filter(m=>!m.outcome))await act("score",{match:m.id,outcome:{kind:"score",a:inlineTrial?15:11,b:4}});
    if(inlineTrial){
      await act("lock-knockout",{confirmed:true,mode:"random"});
      assert.equal(run.state.matches.filter(match=>match.stage==="knockout").length,3);
      assert.equal(run.state.matchFormats.knockout,5);
      assert.ok(run.state.matches.filter(match=>match.stage==="knockout").every(match=>match.gameRules.target===21));
      await act("schedule",{stage:"knockout",start:"17:00",minutes:25,courts:["Centre Show Court"]});
      for(const m of run.state.matches.filter(m=>m.stage==="knockout"&&!m.outcome))
        await act("score",{match:m.id,outcome:{kind:"series",games:[[21,12],[18,21],[21,15],[21,17]]}});
      console.log("13-entry tournament: rally to 15 via referee with undo, pool winners advance, best of five rally to 21 enforced in knockout.");
    }
    await act("publish",{confirmed:true});
    if(managed)assert.equal((await guidance()).published,true);
    const publicResult="/events/"+event.slug+"/results/"+division.id;
    assert.match((await request(publicResult)).data,/Organiser-verified results/);
    if(callPilot&&process.env.WPU_QA_EVENT_REPLAY==="1"){
      const api="/api/event-studio/replays",path="/events/"+event.slug+"/replays";
      const {data:desk}=await request(api+"?"+new URLSearchParams({event:event.id,lang:"zh-Hans"}),{cookie:host.cookie});
      const completed=desk.entries.find(m=>m.code===liveCode&&m.eligible);assert.ok(completed,JSON.stringify(desk));
      const replay={event:event.id,code:liveCode,revision:completed.revision,scheduleRevision:desk.scheduleRevision,url:"https://www.twitch.tv/videos/123456",published:true,rightsConfirmed:true};
      await request(api,{cookie:referee,status:404,body:replay});
      await request(api,{cookie:host.cookie,status:400,body:{...replay,rightsConfirmed:false}});
      await request(api,{cookie:host.cookie,status:400,body:{...replay,url:"https://www.twitch.tv/fictional"}});
      await request(path,{status:404});
      await request(api,{cookie:host.cookie,body:replay});
      await request(api,{cookie:host.cookie,status:409,body:replay});
      const zhPage=await request(path+"?lang=zh-Hans");assert.match(zhPage.data,/观看回放/);
      assert.match(zhPage.data,/www.twitch.tv\/videos\/123456/);
      if(base&&process.env.WPU_QA_EVENT_CALL_BROWSER==="1"){
        const {chromium}=await import("playwright");
        const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
        try{for(const [width,lang] of [[390,"zh-Hans"],[1440,"en"]]){
          const p=await browser.newPage({viewport:{width,height:850}});await p.goto(base+path+"?lang="+lang,{waitUntil:"domcontentloaded"});
          const link=p.getByRole("link",{name:lang==="zh-Hans"?"观看回放":"Watch replay"});
          await link.waitFor({timeout:30000});assert.equal(await link.getAttribute("href"),replay.url);
          assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));await p.close();
        }}finally{await browser.close();}
      }
      await request(api,{cookie:host.cookie,body:{...replay,revision:completed.revision+1,published:false}});
      await request(path,{status:404});
      console.log("Recorded replay: completed public fixture, rights confirmation, participant denial, stale revision rejection, multilingual browser and withdrawal verified.");
    }
    const resultsPage=(await request("/events/"+event.slug)).data;
    assert.match(resultsPage,/id="event-results"/);
    if(poolCount===2){
      const result=(await request(publicResult)).data;
      assert.match(result,/Pool standings/);
      assert.doesNotMatch(result,/Pools, then knockout/);
    }
    const {data:{closeout}}=await request(runApi+"?"+new URLSearchParams({event:event.id,view:"event-closeout"}),{cookie:host.cookie});
    assert.equal(closeout.status,"ready");
    if(managed){
      assert.ok(closeout.divisions.every(d=>!("standalonePilot" in d)&&!("teamPilot" in d)),
        "Enabling new test formats does not change existing standard-division sign-off records");
    }
    await request(runApi,{cookie:host.cookie,body:{action:"sign-event-closeout",event:event.id,confirmed:true,basis:closeout.basis}});
    const {data:receipt}=await request(runApi+"?"+new URLSearchParams({event:event.id,view:"event-closeout",receipt:"1"}),{cookie:host.cookie});
    assert.deepEqual(receipt.divisions.map(d=>d.id),[division.id]);
    if(managed)assert.equal((await guidance()).signed,true);
    const {data:{passport}}=await request("/api/passport",{cookie:firstPlayer});
    assert.deepEqual(passport.sportingRecord,{records:[],seasons:[]});
    console.log("Self-serve host pilot: private starter draft through explicit approval, free entries, draw, point-by-point referee handoff, verified publication and signed closeout, all run by the new test host.");
  }finally{globalThis.Date=RealDate;}
}
