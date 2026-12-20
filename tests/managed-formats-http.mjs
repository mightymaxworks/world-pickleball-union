import assert from "node:assert/strict";

export async function verifyManagedFormats({request,signIn,query,host,event,singles,doubles,base,plannerTrial=false}){
  const cookie=host.cookie,studio="/api/event-studio";
  await request(studio,{cookie,body:{action:"publish",id:event.id,revision:event.revision}});
  const registration=(division)=>({event:event.id,division:division.id});
  for(const division of [singles,doubles]){
    const {data:{setup}}=await request(studio+"/entries",{cookie,body:{...registration(division),action:"save-setup",eventRevision:event.revision,
      setupRevision:0,settings:{amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional test.",closesAt:Math.floor(Date.now()/1000)+3600}}});
    await request(studio+"/entries",{cookie,body:{...registration(division),action:"open",setupRevision:setup.revision}});
  }
  const publicPage=(await request("/events/"+event.slug)).data;
  assert.match(publicPage,/Multi-format organiser pilot/);
  assert.ok(!(await request("/events")).data.includes(event.draft.title));
  const players=await Promise.all(Array.from({length:8},(_,i)=>signIn((plannerTrial?"planner-pilot-":"mixed-pilot-")+i,"Mixed Player"+i,(plannerTrial?190:100)+i)));
  const entry=(division,player,action,extra)=>request("/api/events/entries",{cookie:player.cookie,body:{event:event.slug,division:division.id,action,...extra}});
  // The same WPU identity enters singles and mixed doubles.
  for(const player of players.slice(0,3)){
    await entry(singles,player,"birthDate",{birthDate:"1981-01-01"});
    assert.equal((await entry(singles,player,"enter")).data.entry.status,"confirmed");
  }
  for(let i=0;i<players.length;i+=2){
    for(const player of players.slice(i,i+2))await entry(doubles,player,"birthDate",{birthDate:"1981-01-01"});
    const {data:{entry:invited}}=await entry(doubles,players[i],"enter");
    assert.equal(invited.status,"invited");
    assert.equal((await entry(doubles,players[i+1],"accept",{invite:invited.invite})).data.entry.status,"confirmed");
  }
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?",event.id);
  const runApi=studio+"/run";
  const get=async args=>(await request(runApi+"?"+new URLSearchParams({event:event.id,...args}),{cookie})).data;
  const guide=async division=>(await get({view:"pilot-guide",division:division.id})).progress;
  async function desk(division,entrantKind){
    const args={...registration(division),entrantKind};
    let {run}=await get(args);
    return {
      get run(){return run;},
      async act(action,fields={},status=200){
        const {data}=await request(runApi,{cookie,status,body:{...args,action,revision:run.revision,...fields}});
        if(status===200)run=data.run;
        return data;
      },
    };
  }
  const s=await desk(singles,"singles"), d=await desk(doubles,"doubles");
  for(const x of [s,d]){
    await x.act("check-in",{ids:x.run.candidates.map(c=>c.id)});
    await x.act("lock");
  }
  if(plannerTrial){
    const date=event.draft.date;
    const courts=["Court 1","Court 2"].map((name,i)=>({id:"court-"+(i+1),name}));
    const plan={id:"live",name:"Fictional guided schedule",days:[date],courts,
      windows:courts.map(c=>({date,court:c.id,start:480,end:1200})),bookings:[],rules:[],placements:[],timing:{minutes:20,rest:15}};
    const command=(action,fields={},status=200)=>request(runApi,{cookie,status,body:{event:event.id,action,...fields}});
    const schedule=(fields,status=200)=>request(studio+"/schedule",{cookie,status,body:{event:event.id,...fields}});
    const spectator=async()=>(await request("/events/"+event.slug+"?view=courts")).data;
    const {data:venue}=await schedule({eventRevision:event.revision,revision:0,privateFixtures:true,book:{plans:[plan]}});
    assert.equal(venue.book.publication.stage,"private");
    assert.match(await spectator(),/Confirmed match times will appear here/);
    await schedule({action:"publish-programme",revision:0},409);
    const {data:programme}=await schedule({action:"publish-programme",revision:venue.revision});
    assert.match(await spectator(),/Provisional programme/);
    assert.doesNotMatch(await spectator(),/wpu-match-times/);
    const before=await get({view:"schedule"});
    const target=before.matches.find(m=>m.division===singles.id&&m.entries?.some(e=>e.divisions.length===2));
    assert.ok(target,"The organizer sees shared players and their divisions.");
    const {data:single}=await command("suggest-court-plan",{date,match:target.id});
    assert.equal(single.moves.length,1);
    assert.equal(single.moves[0].id,target.id);
    const {data:unbookedLater}=await command("suggest-court-plan",{date,match:target.id,laterOnly:true},422);
    assert.match(unbookedLater.error,/No later slot.*No booking was changed/);
    assert.deepEqual(await get({view:"schedule"}),before);
    const {data:batch}=await command("suggest-court-plan",{date});
    assert.deepEqual(new Set(batch.preview.changes.map(c=>c.division)),new Set([singles.id,doubles.id]));
    const matchById=new Map(before.matches.map(m=>[m.id,m]));
    const minute=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
    for(const booking of batch.moves){
      for(const peer of batch.moves){
        if(peer.id<=booking.id)continue;
        const here=matchById.get(booking.id), there=matchById.get(peer.id);
        const shared=players.some((_,index)=>{
          const name="Mixed Player"+index;
          return here.title.includes(name)&&there.title.includes(name);
        });
        if(shared||peer.courtId===booking.courtId)assert.ok(Math.abs(minute(peer.time)-minute(booking.time))>=(shared?35:20));
      }
    }
    assert.deepEqual(await get({view:"schedule"}),before);
    const apply={moves:batch.moves,basis:batch.basis,confirmed:true,receipt:batch.preview.receipt};
    await command("event-court-plan",{...apply,receipt:"0".repeat(64)},409);
    if(base){
      const {chromium}=await import("playwright");
      const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
      try{
        const page=await browser.newPage({viewport:{width:320,height:800}});
        page.setDefaultTimeout(12000);
        const split=cookie.indexOf("=");
        await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
        await page.goto(base+"/event-studio?"+new URLSearchParams({event:event.id}));
        await page.getByLabel("View",{exact:true}).selectOption("courts");
        const steps=page.getByRole("navigation",{name:"Schedule steps"});
        await steps.getByRole("button",{name:"Venue setup",exact:true}).click();
        await page.getByRole("heading",{name:"Venue & courts",exact:true}).waitFor();
        await steps.getByRole("button",{name:"Court board",exact:true}).click();
        await page.getByRole("group",{name:"Tournament stage"}).getByRole("button",{name:"Get ready",pressed:true}).waitFor();
        const next=page.getByRole("region",{name:"Next scheduling job"});
        await next.getByRole("button",{name:"Find a court",exact:true}).press("Enter");
        await page.getByRole("region",{name:"Recommended move",exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
        assert.deepEqual(await get({view:"schedule"}),before);
        await next.getByRole("button",{name:"Suggest a schedule",exact:true}).click();
        await page.getByRole("region",{name:"Recommended bookings",exact:true}).waitFor();
        await page.getByRole("button",{name:"Confirm schedule",exact:true}).click();
        await page.getByText(/Saved [0-9]+ court bookings/).waitFor();
        await page.setViewportSize({width:1440,height:900});
        await page.getByRole("button",{name:"Detailed timeline",exact:true}).click();
        const timeline=page.getByRole("region",{name:"Court timeline",exact:true});
        const source=timeline.getByRole("article",{name:"Court 1",exact:true}).locator('[draggable="true"]').first();
        const destination=timeline.locator('[data-drop-court="court-2"]');
        const transfer=await page.evaluateHandle(()=>new DataTransfer());
        await source.dispatchEvent("dragstart",{dataTransfer:transfer});
        await destination.dispatchEvent("dragover",{dataTransfer:transfer});
        await destination.dispatchEvent("drop",{dataTransfer:transfer});
        await transfer.dispose();
        const moveDialog=page.getByRole("dialog",{name:"Move match",exact:true});
        try{await moveDialog.getByRole("region",{name:"Recommended move"}).getByText(/Court 2/).waitFor();}
        catch(error){throw new Error("Managed court drag failed: "+await moveDialog.innerText({timeout:1000}).catch(()=> "No review opened"),{cause:error});}
        await moveDialog.getByRole("button",{name:"Close",exact:true}).click();
        await page.setViewportSize({width:320,height:800});

        assert.match(await spectator(),/Provisional programme/);
        assert.doesNotMatch(await spectator(),/wpu-match-times/);
        const privatePassport=(await request("/passport/entries",{cookie:players[0].cookie})).data;
        assert.doesNotMatch(privatePassport,/aria-label="Match schedule"|View my match|view=courts&amp;match=/);
        await steps.getByRole("button",{name:"Publish schedule",exact:true}).click();
        await page.getByRole("button",{name:"Preview detailed fixtures",exact:true}).click();
        await page.getByRole("region",{name:"Spectator schedule preview"}).waitFor();
        assert.doesNotMatch(await spectator(),/wpu-match-times/);
        await page.getByRole("button",{name:"Publish detailed fixtures",exact:true}).click();
        await page.getByRole("status").filter({hasText:"Detailed fixtures are public."}).waitFor();
        await steps.getByRole("button",{name:"Court board",exact:true}).click();
        await page.getByRole("button",{name:"Detailed timeline",exact:true}).click();
        const move=page.getByRole("region",{name:"Match day summary"}).getByRole("button",{name:"Move match",exact:true}).first();
        await move.click();
        const alternatives=page.getByRole("button",{name:"Other times",exact:true});
        await alternatives.click();
        await page.getByRole("dialog",{name:"Move match"}).getByRole("button",{name:"Close",exact:true}).click();
        const reviewResponse=page.waitForResponse(r=>r.request().method()==="POST"&&r.url().endsWith("/api/event-studio/run")&&
          r.request().postDataJSON().action==="suggest-court-plan");
        await move.click();
        const moveReview=await (await reviewResponse).json();
        const [change]=moveReview.preview.changes;
        assert.notDeepEqual(change.before,change.after);
        await page.getByRole("button",{name:"Confirm move",exact:true}).click();
        await page.getByText("Court booking saved.",{exact:true}).waitFor();
        const moved=(await get({view:"schedule"})).matches.find(m=>m.id===change.id);
        assert.equal(moved.court,change.after.court);
        assert.equal(moved.time,change.after.time);
        assert.match(await spectator(),new RegExp(change.after.time));
        // Independent player context: the direct Passport link opens one public booking.
        const playerPage=await browser.newPage({viewport:{width:320,height:844}});
        try{
          const playerCookie=players[0].cookie,split=playerCookie.indexOf("=");
          await playerPage.context().addCookies([{url:"https://localhost",name:playerCookie.slice(0,split),value:playerCookie.slice(split+1),secure:true,httpOnly:true}]);
          await playerPage.goto(base+"/passport/entries");
          const shortcut=playerPage.getByRole("region",{name:"My next match"}).getByRole("link",{name:"View my match",exact:true});
          const href=await shortcut.getAttribute("href");
          assert.match(href,/view=courts&match=.+#match-day/);
          await shortcut.focus();
          assert.equal(await shortcut.evaluate(el=>el===document.activeElement),true);
          assert.ok(await shortcut.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
          await playerPage.keyboard.press("Enter");
          await playerPage.getByText("1 matching match",{exact:true}).waitFor();
          assert.equal(await playerPage.getByRole("searchbox",{name:"Find a match"}).inputValue(),new URL(href,base).searchParams.get("match"));
          assert.equal(await playerPage.locator(".wpu-match-times > li").count(),1);
          assert.equal(await playerPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
          await playerPage.setViewportSize({width:1440,height:900});
          await playerPage.getByRole("button",{name:"Clear filters",exact:true}).click();
          assert.ok(await playerPage.locator(".wpu-match-times > li").count()>1);
        }finally{await playerPage.close();}

        // Simulate a schedule imported before cross-division booking guards existed.
        // The test query is bound to the disposable native D1 fixture, not a live service.
        const scheduled=await get({view:"schedule"});
        const focus=scheduled.matches.find(m=>m.id===target.id&&m.movable&&m.time);
        const peer=scheduled.matches.find(m=>m.division===doubles.id&&m.movable&&m.time);
        assert.ok(focus&&peer);
        const [oldPeer]=await query("SELECT revision,state_json FROM wpu_tournament_runs WHERE event_id=? AND division_id=?",event.id,doubles.id);
        const state=JSON.parse(oldPeer.state_json);
        Object.assign(state.matches.find(m=>m.id===peer.match),{court:focus.court,courtId:focus.courtId,date:focus.day,time:focus.time});
        let fixtureRevision=oldPeer.revision;
        const seedPeer=async value=>{
          const [updated]=await query("UPDATE wpu_tournament_runs SET revision=revision+1,state_json=? WHERE event_id=? AND division_id=? AND revision=? RETURNING revision",
            value,event.id,doubles.id,fixtureRevision);
          assert.ok(updated,"The disposable overlap fixture advances and audits its revision.");
          fixtureRevision=updated.revision;
        };
        await seedPeer(JSON.stringify(state));
        try{
          const conflicts=await get({view:"attention"});
          const item=conflicts.attention.items.find(i=>i.matchCode===focus.matchCode&&i.recommendation?.id===focus.id);
          assert.ok(item,"The actual Attention endpoint returns an actionable task for the exact conflict.");
          const dashboard=base+"/event-studio?"+new URLSearchParams({event:event.id,step:"live"});
          const openTask=async()=>{
            const attention=page.getByRole("region",{name:"Event attention",exact:true});
            await attention.getByRole("heading",{name:/Needs attention/}).waitFor();
            const row=attention.getByRole("listitem").filter({has:page.getByText(focus.matchCode,{exact:true})});
            if(!(await row.count())){
              const expand=attention.getByRole("button",{name:"Show all tasks",exact:true});
              if(await expand.isVisible())await expand.click();
            }
            await row.waitFor();
            return {attention,row};
          };
          await page.setViewportSize({width:390,height:844});
          await page.goto(dashboard);
          const {row:mobileTask}=await openTask();
          const label={"court-conflict":"Review overlapping court bookings","player-conflict":"Review player overlap",
            "rest-conflict":"Review player rest","referee-conflict":"Review referee conflict"}[item.reason];
          await mobileTask.getByRole("button",{name:label,exact:true}).click();
          const exact=page.getByRole("dialog",{name:"Move match",exact:true});
          const matchPlayers=exact.getByRole("group",{name:"Match players",exact:true});
          await matchPlayers.waitFor();
          for(const name of focus.entries.map(e=>e.name))assert.ok((await matchPlayers.innerText()).includes(name));
          await exact.getByRole("button",{name:"Close",exact:true}).click();
          await page.setViewportSize({width:1440,height:900});
          await page.goto(dashboard);
          const {attention,row:desktopTask}=await openTask();
          const fix=desktopTask.getByRole("button",{name:"Preview one fix",exact:true});
          await fix.press("Enter");
          const movePreview=page.getByRole("dialog",{name:"Move match",exact:true});
          const recommended=movePreview.getByRole("region",{name:"Recommended move",exact:true}).getByText(new RegExp("Current · .*"+focus.time));
          await recommended.waitFor();
          await movePreview.locator(":focus").waitFor();
          await page.keyboard.press("Escape");
          await movePreview.waitFor({state:"detached"});
          await fix.and(page.locator(":focus")).waitFor(); // Cancel returns to the still-available task.
          let current=(await get({view:"schedule"})).matches.find(m=>m.id===focus.id);
          assert.equal(current.time,focus.time,"Opening and cancelling the actual Attention preview saves nothing.");
          await page.keyboard.press("Enter"); // The returned focus can open the same preview without a mouse.
          await recommended.waitFor();
          await movePreview.getByRole("button",{name:"Confirm move",exact:true}).press("Enter");
          await attention.getByRole("status").filter({hasText:"Move saved."}).waitFor();
          await movePreview.waitFor({state:"detached"});
          await attention.getByRole("heading",{name:"Event attention",exact:true}).and(page.locator(":focus")).waitFor();
          current=(await get({view:"schedule"})).matches.find(m=>m.id===focus.id);
          assert.ok(current.time>focus.time,"Confirm affected the exact planned fixture.");
          assert.equal((await get({view:"schedule"})).matches.find(m=>m.id===peer.id).time,focus.time,"Confirm kept the peer booking.");
        }finally{await seedPeer(oldPeer.state_json);}
      }finally{await browser.close();}
    }else{
      await command("event-court-plan",apply);
      const board=await get({view:"schedule"});
      await schedule({action:"publish-fixtures",revision:programme.revision,basis:board.publicationBasis});
    }
    await command("event-court-plan",apply,409);
    const afterBatch=await get({view:"schedule"});
    const bookedTarget=afterBatch.matches.find(m=>m.movable&&m.time);
    assert.ok(bookedTarget,"An upcoming booked match is available for the later-only preview.");
    const {data:attentionMove}=await command("suggest-court-plan",{date,match:bookedTarget.id,laterOnly:true});
    assert.equal(attentionMove.moves.length,1);
    assert.equal(attentionMove.moves[0].id,bookedTarget.id);
    assert.equal(attentionMove.preview.changes[0].before.time,bookedTarget.time);
    assert.ok(attentionMove.moves[0].time>bookedTarget.time);
    assert.deepEqual(await get({view:"schedule"}),afterBatch,"Reviewing one later move does not save it.");
    await command("event-court-plan",{moves:attentionMove.moves,basis:attentionMove.basis,receipt:attentionMove.preview.receipt},422);
    assert.deepEqual(await get({view:"schedule"}),afterBatch,"Missing confirmation cannot move a booking.");
    const publicCourts=(await request("/events/"+event.slug+"?view=courts")).data;
    assert.match(publicCourts,/wpu-match-times/);
    assert.ok(batch.moves.some(m=>publicCourts.includes(m.time)));
    const publicPassport=(await request("/passport/entries",{cookie:players[0].cookie})).data;
    assert.match(publicPassport,/aria-label="Match schedule"/);
    assert.match(publicPassport,/View my match/);
    assert.match(publicPassport,/view=courts&amp;match=[^" ]+#match-day/);
    console.log("Schedule workspace verified shared-player rest, manual review, moving a fixture, and private → programme → detailed publication for spectators and Passport.");
    return;
  }
  await s.act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]});
  await d.act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]},422);
  const conflict=await d.act("schedule",{start:"09:00",minutes:20,courts:["Court 2"]},422);
  assert.match(conflict.error,/player|rest/i);
  await d.act("schedule",{start:"12:00",minutes:20,courts:["Court 1"]});
  const day=event.draft.date;
  const courts=["Court 1","Court 2"].map((name,i)=>({id:"court-"+(i+1),name}));
  const plan={id:"live",name:"Fictional court recovery",days:[day],courts,
    windows:courts.map(c=>({date:day,court:c.id,start:480,end:1200})),bookings:[],rules:[],placements:[]};
  const saveVenue=revision=>request(studio+"/schedule",{cookie,body:{event:event.id,eventRevision:event.revision,revision,privateFixtures:true,book:{plans:[plan]}}});
  const legacyVenue=await saveVenue(0);
  assert.equal(legacyVenue.data.book.publication,undefined,"Adding a venue to an already visible schedule preserves its visibility.");
  const referee=await signIn("venue-recovery-referee","Court Recovery Official",115);
  const [official]=await query(`SELECT public_player_code AS code FROM wpu_player_profiles p JOIN wpu_accounts a ON a.person_id=p.person_id
    JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized='venue-recovery-referee@solo.wpu.test'`);
  const refereeMatch=s.run.state.matches.find(m=>m.time==="09:20").id;
  // Choose disjoint fixtures by their actual persisted person keys, not
  // display names or a particular seed order. A pool draw may place the
  // two entirely non-singles pairs in different groups.
  const entries=await query("SELECT id,lead_id,partner_id FROM wpu_event_entries WHERE event_id=?",event.id);
  const byEntry=new Map(entries.map(e=>[e.id,[e.lead_id,e.partner_id].filter(Boolean)]));
  const participants=(desk,m)=>[m.a,m.b].flatMap(i=>byEntry.get(desk.run.state.pairs[i]?.id)??[]);
  const candidates=s.run.state.matches.flatMap(sm=>d.run.state.matches
    .filter(dm=>participants(s,sm).length===2&&participants(d,dm).length===4&&
      !participants(s,sm).some(id=>participants(d,dm).includes(id)))
    .map(dm=>({sm,dm})));
  assert.ok(candidates.length,"The mixed draw contains disjoint singles and doubles fixtures");
  const {sm:conflictingSingle,dm:disjoint}=candidates[0];
  const move={match:disjoint.id,court:"Court 2",courtId:"court-2",date:day,time:conflictingSingle.time,shiftLater:false};
  await s.act("official-assign",{match:conflictingSingle.id,playerCode:official.code});
  await d.act("official-assign",{match:disjoint.id,playerCode:official.code});
  const blocked=await d.act("match-court",{...move,preview:true},422);
  assert.match(blocked.error,/referee.*booked/i);
  await d.act("official-assign",{match:disjoint.id,playerCode:""});
  const {data:permitted}=await request(runApi,{cookie,body:{...registration(doubles),entrantKind:"doubles",action:"match-court",revision:d.run.revision,...move,preview:true}});
  assert.ok(permitted.preview,"Removing the referee restores the conflict-free preview");
  await d.act("match-court",{...move,confirmed:true});
  const assignmentConflict=await d.act("official-assign",{match:disjoint.id,playerCode:official.code},422);
  assert.match(assignmentConflict.error,/referee.*booked/i);
  assert.equal(d.run.state.matches.find(m=>m.id===disjoint.id).official,undefined);
  await d.act("match-court",{match:disjoint.id,court:disjoint.court,courtId:"court-1",date:day,time:disjoint.time,shiftLater:false,confirmed:true});
  await s.act("official-assign",{match:conflictingSingle.id,playerCode:""});
  await s.act("official-assign",{match:refereeMatch,playerCode:official.code});
  // Confirm the actual final court plan only after all fictional scheduling edits.
  const {readiness}=await get({view:"launch"});
  await request(runApi,{cookie,body:{event:event.id,action:"save-rehearsal",basis:readiness.basis,steps:["draw","courts","score"]}});
  const saved=(await get({view:"launch"})).readiness;
  await request(runApi,{cookie,body:{event:event.id,action:"confirm-launch",basis:saved.basis,launchBasis:saved.launchBasis,confirmed:true}});
  const assignment=async()=>(await request(studio+"/official",{cookie:referee.cookie})).data.fixtures.find(f=>f.id===refereeMatch);
  assert.equal((await assignment()).court,"Court 1");
  const RealDate=globalThis.Date;
  const VenueDate=class extends RealDate{
    constructor(...args){super(...(args.length?args:[day+"T09:00:00+08:00"]));}
    static now(){return RealDate.parse(day+"T09:00:00+08:00");}
  };
  globalThis.Date=VenueDate;
  try{
    await s.act("start-match",{match:s.run.state.matches[0].id});
    await request(runApi,{cookie,body:{event:event.id,action:"event-court-estimate",
      id:singles.id+":"+s.run.state.matches[0].id,revision:s.run.revision,minutes:40}});
  }finally{globalThis.Date=RealDate;}
  const board=async()=>(await get({view:"schedule"})).matches;
  const before=await board();
  const started=before.find(m=>m.state==="In play");
  assert.ok(started);
  const anchor=before.find(m=>m.division===singles.id&&m.movable);
  const body={event:event.id,action:"event-court-delay",anchor:anchor.id,minutes:0,relocate:true};
  const recover=(extra,status=200)=>request(runApi,{cookie,status,body:{...body,...extra}});
  await recover({anchor:started.id,preview:true},422);
  globalThis.Date=VenueDate;
  try{
    const {data:{preview:later}}=await recover({preview:true});
    assert.ok(later.option.firstTime>="09:40","A late match must finish before its players can be moved to another court.");
  }finally{globalThis.Date=RealDate;}
  const {data:{preview}}=await recover({preview:true});
  assert.equal(preview.option.court,"Court 2");
  assert.equal(preview.option.minutes,0);
  assert.deepEqual(new Set(preview.changes.map(m=>m.division)),new Set([singles.id,doubles.id]));
  assert.ok(preview.changes.every(m=>m.before===m.after&&m.beforeCourt==="Court 1"&&m.afterCourt==="Court 2"));
  assert.deepEqual(await board(),before);
  if(process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER==="1"){
    const {chromium}=await import("playwright");
    const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
    try{
      const page=await browser.newPage({viewport:{width:390,height:900}});
      const split=cookie.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+"/event-studio?"+new URLSearchParams({event:event.id,step:"live"}));
      await page.getByLabel("View",{exact:true}).selectOption("courts");
      const allDivisions=page.getByRole("button",{name:"All divisions",exact:true});
      if(await allDivisions.count())await allDivisions.click();
      const timeline=page.getByRole("region",{name:"Court timeline",exact:true});
      const reveal=page.getByRole("button",{name:"Detailed timeline",exact:true});
      await reveal.or(timeline).first().waitFor();
      if(!await timeline.isVisible())await reveal.click();
      const court=timeline.getByRole("article",{name:"Court 1",exact:true});
      await court.getByRole("button",{name:"Running late?",exact:true}).click();
      await page.getByRole("button",{name:"Court unavailable? Move matches",exact:true}).press("Enter");
      await page.getByRole("button",{name:"Find another court",exact:true}).press("Enter");
      const review=page.getByRole("region",{name:"Matches that will move"});
      await review.getByText(/First match at 09:20/).waitFor();
      assert.equal(await review.evaluate(node=>node===document.activeElement),true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
    }finally{await browser.close();}
    assert.deepEqual(await board(),before);
  }
  const confirm={confirmed:true,destination:"Court 2",receipt:preview.receipt};
  await recover({...confirm,destination:"Court 1"},409);
  await saveVenue(1);
  await recover(confirm,409);
  assert.deepEqual(await board(),before);
  const {data:{preview:fresh}}=await recover({preview:true});
  await recover({...confirm,receipt:fresh.receipt});
  await recover({...confirm,receipt:fresh.receipt},409);
  const revised=await board();
  assert.equal((await assignment()).court,"Court 2");
  assert.deepEqual(revised.find(m=>m.id===started.id),{...started,revision:started.revision+1});
  assert.ok(fresh.changes.every(change=>revised.some(m=>m.id===change.id&&m.court==="Court 2"&&m.time===change.after)));
  const publicCourts=(await request("/events/"+event.slug+"?view=courts")).data;
  assert.match(publicCourts,/Court 2/);
  assert.match(publicCourts,/09:20/);
  const publicEntry=(await request("/passport/entries",{cookie:players[0].cookie})).data;
  assert.match(publicEntry,/Court 2/);
  console.log("Managed venue recovery moved upcoming matches across both divisions, preserved the match in play, and rejected stale confirmations.");
  // Refresh the match revisions after the event-wide recovery.
  const recoveredSingles=await desk(singles,"singles"), recoveredDoubles=await desk(doubles,"doubles");
  const score=async x=>{
    for(;;){
      const match=x.run.state.matches.find(m=>!m.outcome&&m.a>=0&&m.b>=0);
      if(!match)return;
      await x.act("score",{match:match.id,outcome:{kind:"score",a:11,b:4}});
    }
  };
  await score(recoveredSingles);
  await recoveredSingles.act("publish",{confirmed:true});
  assert.equal((await guide(singles)).anotherDivisionBlocked,true);
  await score(recoveredDoubles);
  assert.equal((await guide(doubles)).awaitingKnockout,true);
  await recoveredDoubles.act("lock-knockout",{confirmed:true});
  await recoveredDoubles.act("schedule",{stage:"knockout",start:"15:00",minutes:20,courts:["Court 1"]});
  await score(recoveredDoubles);
  await recoveredDoubles.act("publish",{confirmed:true});
  const {closeout}=await get({view:"event-closeout"});
  assert.equal(closeout.status,"ready");
  await request(runApi,{cookie,body:{event:event.id,action:"sign-event-closeout",basis:closeout.basis,confirmed:true}});
  const receipt=await get({view:"event-closeout",receipt:"1"});
  assert.deepEqual(new Set(receipt.divisions.map(x=>x.id)),new Set([singles.id,doubles.id]));
  for(const division of [singles,doubles]){
    assert.match((await request("/events/"+event.slug+"/results/"+division.id)).data,/Organiser-verified results/);
    assert.equal((await guide(division)).signed,true);
  }
  const passport=(await request("/api/passport",{cookie:players[0].cookie})).data.passport;
  assert.deepEqual(passport.sportingRecord,{records:[],seasons:[]});
  console.log("One approved organiser published a multi-format test event, confirmed mixed partners, rejected venue and shared-player clashes, finished the bracket and signed off both divisions.");
}


