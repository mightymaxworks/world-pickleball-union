import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {newDivision} from "../src/lib/events/competition.ts";
import {defaultPlan} from "../src/lib/scheduling/planner.ts";
import {emptyDraft} from "../src/lib/events/model.ts";

export async function verifyExternal({request,signIn,organiser,organisation,query,reopen,base}){
  const studio="/api/event-studio",entries=studio+"/entries",run=studio+"/run";
  const post=(path,body,status=200)=>request(path,{cookie:organiser,body,status});
  const singles={...newDivision("singles",randomUUID(),[]),name:"External Singles",format:"pools",capacity:4};
  const doubles={...newDivision("mixed",randomUUID(),[singles]),name:"External Doubles",format:"pools",capacity:4};
  const men={...newDivision("mens-singles",randomUUID(),[]),name:"External Men",format:"round-robin",capacity:4};
  const masters={...men,id:randomUUID(),name:"External Men 35+",minimumAge:35};
  const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const draft={...emptyDraft(),title:"External Roster Test Cup",date,timezone:"Asia/Singapore",venue:"Practice Courts",divisions:[singles,doubles,men,masters]};
  const {data:{event:created}}=await post(studio,{action:"create",organisation,draft},201);
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  const soloCsv="first_name,last_name,gender,date_of_birth,player_id,team_id\n"+Array.from({length:4},(_,i)=>"Imported,Lead "+i+",male,,lead-"+i+",").join("\n");
  const pairCsv="first_name,last_name,gender,date_of_birth,player_id,team_id\n"+Array.from({length:3},(_,i)=>"Imported,Lead "+i+",male,,lead-"+i+",pair-"+i+"\nImported,Partner "+i+",female,,partner-"+i+",pair-"+i).join("\n");
  const command=(d,csv,action="preview-external",extra={})=>({action,event:created.id,division:d.id,csv,...extra});
  await post(entries,command(singles,soloCsv),404);
  env.WPU_EXTERNAL_ROSTER_EVENT_ID=created.id;
  await post(entries,command(singles,soloCsv),409);
  const {data:{event}}=await post(studio,{action:"publish",id:created.id,revision:created.revision});
  const outsider=await signIn("external-outsider","Outside Player",19);
  await request(entries,{body:command(singles,soloCsv),status:401});
  await request(entries,{cookie:outsider.cookie,body:command(singles,soloCsv),status:404});
  const count=async table=>(await query("SELECT count(*) AS n FROM "+table))[0].n;
  const accounts=await count("wpu_accounts"), people=await count("wpu_persons");
  await post(entries,command(singles,soloCsv,"import-external",{receipt:"bad"}),409);
  const {data:preview}=await post(entries,command(singles,soloCsv));
  assert.equal(preview.preview.length,4);
  assert.equal(await count("wpu_event_external_rosters"),0);
  assert.equal(await count("wpu_event_registration"),0);
  await post(entries,command(singles,soloCsv.replace("Lead 0","Changed"),"import-external",{receipt:preview.receipt}),409);
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const {verifyExternalBrowser}=await import("./external-roster-browser.mjs");
    await verifyExternalBrowser({base,organiser,title:draft.title,csv:soloCsv});
  }else await post(entries,command(singles,soloCsv,"import-external",{receipt:preview.receipt}));
  assert.equal((await post(entries,command(singles,soloCsv,"import-external",{receipt:preview.receipt}))).data.duplicate,true);
  await post(entries,command(doubles,pairCsv.replace("Imported,Lead 0","Different,Lead 0")),422);
  const {data:pairPreview}=await post(entries,command(doubles,pairCsv));
  const body=command(doubles,pairCsv,"import-external",{receipt:pairPreview.receipt});
  const results=await Promise.all([post(entries,body),post(entries,body)]);
  assert.equal(results.filter(r=>!r.data.duplicate).length,1);
  const editor=(d,cookie=organiser)=>request(entries+"?"+new URLSearchParams({event:event.id,division:d.id,view:"external-roster"}),{cookie});
  const save=(d,version,players,extra={})=>({action:"save-external",event:event.id,division:d.id,version,players,...extra});
  const person=(firstName,lastName,gender="",birthDate="")=>({firstName,lastName,gender,birthDate});
  let working=(await editor(doubles)).data;
  await request(entries+"?"+new URLSearchParams({event:event.id,division:doubles.id,view:"external-roster"}),{cookie:outsider.cookie,status:404});
  const sharedPlayer=working.players.find(p=>p.name==="Imported Lead 3");
  assert.ok(sharedPlayer);
  const manual=[{existing:sharedPlayer.key},person("Manual","Parner","female","1994-03-18")];
  await post(entries,save(doubles,working.version,manual));
  await post(entries,save(doubles,working.version,manual),409);
  working=(await editor(doubles)).data;
  const unpublished=await request(studio+"/claims?"+new URLSearchParams({event:event.id}),{cookie:organiser});
  assert.deepEqual(unpublished.data.players,[]);
  await post(studio+"/claims",{event:event.id,action:"issue",player:sharedPlayer.key,revision:0,checkedInPerson:true},409);
  const added=working.entries.find(e=>e.label.includes("Manual Parner"));
  assert.ok(added);
  await post(entries,save(doubles,working.version,[manual[0],person("Manual","Partner","female","1994-03-18")],{entry:added.id}));
  working=(await editor(doubles)).data;
  assert.ok(working.entries.find(e=>e.id===added.id).label.includes("Manual Partner"));
  assert.equal(working.entries.length,4);
  assert.equal((await post(entries,body)).data.duplicate,true);
  assert.equal(await count("wpu_event_external_rosters"),2);
  const hybridRejection=await post(entries,{action:"open",event:event.id,division:doubles.id,setupRevision:0},409);
  assert.match(hybridRejection.data.error,/division uses organiser entries/);
  assert.equal(await count("wpu_event_entries"),0);
  for(const d of [singles,doubles]){
    const roster=(await request(entries+"?"+new URLSearchParams({event:event.id,division:d.id}),{cookie:organiser})).data;
    assert.equal(roster.registered.find(r=>r.divisionId===d.id).counts.confirmed,4);
    assert.equal(roster.roster.items.length,4);
    assert.ok(roster.registered.every(r=>!r.accepting&&r.external));
    await request("/events/"+event.slug+"/enter/"+d.id,{status:404});
    await post(entries,{action:"reset",event:event.id,division:d.id},409);
  }
  const rehearsal=(await request(entries+"?"+new URLSearchParams({event:event.id,view:"rehearsal"}),{cookie:organiser})).data.roster;
  assert.equal(rehearsal.entries.length,8);
  const shared=rehearsal.entries.find(e=>e.division===singles.id).players[0];
  assert.ok(rehearsal.entries.some(e=>e.division===doubles.id&&e.players.some(p=>p.id===shared.id)));
  const desk=(await request(run+"?"+new URLSearchParams({event:event.id,view:"desk"}),{cookie:organiser})).data;
  assert.deepEqual(new Set(desk.divisions.map(d=>d.entrantKind)),new Set(["singles","doubles"]));
  const options=d=>({event:event.id,division:d.id,entrantKind:d===singles?"singles":"doubles"});
  const previewPath=d=>run+"?"+new URLSearchParams({event:event.id,division:d.id,view:"ranking-preview"});
  const ranking=async ()=>(await request(previewPath(doubles),{cookie:organiser})).data.preview;
  await request(previewPath(doubles),{cookie:outsider.cookie,status:404});
  await request(previewPath(doubles),{status:401});
  await request(previewPath(singles),{cookie:organiser,status:404});
  assert.deepEqual(await ranking(),{eligible:true,current:null,draft:null});
  let current;
  async function load(d){current=(await request(run+"?"+new URLSearchParams(options(d)),{cookie:organiser})).data.run;}
  async function act(d,action,data={},status=200){const r=await post(run,{...options(d),action,revision:current.revision,...data},status);if(r.data.run)current=r.data.run;return r.data;}
  for(const d of [singles,doubles]){
    await load(d);
    assert.ok(current.registrationClosed&&current.externalRoster);
    if(!current.state.pairs.length){
      await act(d,"check-in",{ids:current.candidates.map(c=>c.id)});
      await act(d,"lock",{advance:2});
    }
    assert.equal(current.state.pairs.length,4);
    const frozen=(await editor(d)).data;
    assert.equal(frozen.locked,true);
    await post(entries,{action:"remove-external",event:event.id,division:d.id,version:frozen.version,entry:frozen.entries[0].id},409);
    assert.ok(current.state.pairs.every(e=>e.externalPlayers.length===(d===singles?1:2)));
    if(d===doubles){
      const blocked=await act(d,"schedule",{start:"09:00",minutes:15,courts:["Court 3","Court 4"]},422);
      assert.match(blocked.error,/player|rest|overlap/i);
    }
    await act(d,"schedule",{start:d===singles?"09:00":"12:00",minutes:15,courts:["Court 1","Court 2"]});
  }
  const historicDay=new Date(Date.now()-7*86400000).toISOString().slice(0,10);
  const venue=defaultPlan(date);
  venue.days.push(historicDay);
  venue.windows=venue.days.flatMap(date=>venue.courts.map(c=>({date,court:c.id,start:480,end:1200})));
  await post(studio+"/schedule",{event:event.id,revision:0,book:{plans:[venue]}});
  await load(singles);
  const original=current.state.matches[0];
  const {data:proposal}=await post(run,{event:event.id,action:"suggest-court-plan",date:historicDay,match:singles.id+":missing-match"},422);
  assert.match(proposal.error,/fixed|waiting/);
  const {data:historical}=await post(run,{event:event.id,action:"suggest-court-plan",date:historicDay,match:singles.id+":"+original.id});
  assert.equal(historical.preview.changes[0].after.date,historicDay);
  assert.equal(historical.preview.changes[0].before.date,date);
  await load(singles);
  assert.deepEqual(current.state.matches[0],original);
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const {verifyImportedScheduleBrowser}=await import("./external-roster-browser.mjs");
    await verifyImportedScheduleBrowser({base,organiser,event:event.id});
  }

  let savedEvent=event;
  async function saveScoring(formats){
    const draft={...savedEvent.draft,divisions:savedEvent.draft.divisions.map(d=>d.id===singles.id?{...d,matchFormats:formats}:d)};
    const {data}=await post(studio,{action:"save",id:event.id,revision:savedEvent.revision,scoringDivision:singles.id,draft});
    savedEvent=data.event;
    assert.equal(data.scoring.status,"applied");
    await load(singles);
    return data.scoring;
  }
  const first=await act(singles,"score",{match:original.id,outcome:{kind:"score",a:11,b:5}});
  const frozenMatch=first.run.state.matches.find(m=>m.id===original.id);
  const rally={pool:3,knockout:1,rules:{pool:{mode:"rally",target:21,margin:2}}};
  await saveScoring(rally);
  const legacy=structuredClone(current.state);
  const second=legacy.matches.find(m=>!m.outcome);
  second.bestOf=1;
  second.gameRules={mode:"side-out",target:11,margin:2,start:[0,0]};
  await query("UPDATE wpu_tournament_runs SET revision=revision+1,state_json=? WHERE event_id=? AND division_id=?",JSON.stringify(legacy),event.id,singles.id);
  await load(singles);
  assert.equal(current.draftRulesPending,true);
  const repaired=await saveScoring(rally);
  assert.equal(repaired.upcoming,current.state.matches.length-1);
  assert.equal(current.draftRulesPending,false);
  assert.deepEqual(current.state.matches.find(m=>m.id===frozenMatch.id),frozenMatch);
  assert.ok(current.state.matches.filter(m=>!m.outcome).every(m=>m.bestOf===3&&m.gameRules.target===21));
  await saveScoring({pool:1,knockout:1});
  const {data:{recovery}}=await post(studio,{action:"publish",id:event.id,revision:savedEvent.revision},422);
  await post(studio,{action:"publish",id:event.id,revision:savedEvent.revision,keepRegistered:recovery.token});

  await reopen();
  for(const d of [singles,doubles]){
    await load(d);
    if(d===doubles)assert.equal(current.roundPoints.entries[0].now.points,8);
    else assert.equal(current.roundPoints,undefined);
    for(const m of current.state.matches.filter(m=>!m.outcome))await act(d,"score",{match:m.id,outcome:{kind:"score",a:11,b:5}});
    await act(d,"lock-knockout",{confirmed:true,mode:"random"});
    await act(d,"schedule",{stage:"knockout",start:d===singles?"15:00":"17:00",minutes:15,courts:["Court 1","Court 2"]});
    for(const m of current.state.matches.filter(m=>m.stage==="knockout")){
      const live=current.state.matches.find(x=>x.id===m.id);
      if(d===doubles&&live===current.state.matches.at(-1)){
        assert.deepEqual(current.roundPoints.entries[live.a].now,{label:"If runner-up",points:53});
        assert.deepEqual(current.roundPoints.entries[live.a].nextWin,{label:"If champion",points:75});
      }
      await act(d,"score",{match:m.id,outcome:{kind:"score",a:11,b:6}});
    }
    if(d===doubles){
      const p=await ranking();
      assert.equal(p.current,null);
      assert.equal(p.draft.pairs.length,4);
      assert.ok(p.draft.pairs.flatMap(x=>x.players).every(x=>x.state==="pending"));
    }
    await act(d,"publish",{confirmed:true});
    assert.equal(current.provisionalPublications.length,0);
    const published=await request("/events/"+event.slug+"/results/"+d.id);
    assert.match(published.data,/Imported Lead/);
    assert.doesNotMatch(published.data,/Projected WPU points|roundPoints|external:[a-f0-9]{64}|lead-0|1994-03-18|birthDate/);
  }
  assert.equal(await count("wpu_accounts"),accounts);
  assert.equal(await count("wpu_persons"),people);
  assert.equal(await count("wpu_event_entries"),0);
  let menRoster=(await editor(men)).data;
  await post(entries,save(men,menRoster.version,[person("Alex","Runner","female")]),422);
  await post(entries,save(men,menRoster.version,[person("Alex","Runner","male")]));
  menRoster=(await editor(men)).data;
  assert.equal(menRoster.entries[0].players[0].details.birthDate,null);
  const eligibleMaster=(await editor(masters)).data;
  await post(entries,save(masters,eligibleMaster.version,[person("Alex","Runner","male")]),422);
  await post(entries,save(masters,eligibleMaster.version,[person("Senior","Player","male","1970-07-22")]));
  const mastersRoster=(await editor(masters)).data;
  await post(entries,{action:"remove-external",event:event.id,division:masters.id,version:mastersRoster.version,entry:mastersRoster.entries[0].id});
  assert.equal((await editor(masters)).data.entries.length,0);
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"&&process.env.WPU_ROSTER_TEST_WORKBOOK){
    const {verifyOrganiserRosterBrowser}=await import("./external-roster-browser.mjs");
    await verifyOrganiserRosterBrowser({base,organiser,title:draft.title,workbook:process.env.WPU_ROSTER_TEST_WORKBOOK});
  }
  const adminClaims=studio+"/claims",claimPath="/api/passport/claim";
  const listClaims=async()=> (await request(adminClaims+"?"+new URLSearchParams({event:event.id}),{cookie:organiser})).data.players;
  const issue=async (player,email,expected=200)=> (await post(adminClaims,{action:"issue",event:event.id,player:player.key,revision:player.revision,
    ...(email?{email}:{checkedInPerson:true})},expected)).data;
  const redeem=(token,cookie,review,status=200)=>request(claimPath,{cookie,status,body:{token,action:review?"claim":"preview",review,confirmed:!!review}});
  const passport=async cookie=>(await request("/api/passport",{cookie})).data.passport;
  await request(adminClaims+"?"+new URLSearchParams({event:event.id}),{cookie:outsider.cookie,status:404});
  const eligibleClaims=await listClaims();
  const forName=name=>eligibleClaims.find(p=>p.name===name);
  const sharedLead=forName("Imported Lead 0"),partner=forName("Imported Partner 0"),duplicate=forName("Imported Lead 1");
  assert.equal(sharedLead.divisions,2);
  const existing=await signIn("claim-existing","Existing Passport",20);
  const before=await passport(existing.cookie);
  assert.ok(before.playerCode);
  const issued=await issue(sharedLead,"claim-existing@solo.wpu.test");
  assert.match(issued.token,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(JSON.stringify(await listClaims()).includes(issued.token),false);
  assert.equal((await query("SELECT token_hash FROM wpu_event_passport_claims WHERE player_key=?",sharedLead.key))[0].token_hash===issued.token,false);
  await redeem(issued.token,undefined,undefined,401);
  await redeem(issued.token,outsider.cookie,undefined,403);
  const {data:review}=await redeem(issued.token,existing.cookie);
  assert.equal(review.results.length,2);
  assert.equal(review.linked,false);
  await redeem(issued.token,existing.cookie,"f".repeat(64),409);
  await Promise.all([redeem(issued.token,existing.cookie,review.review),redeem(issued.token,existing.cookie,review.review)]);
  assert.ok((await redeem(issued.token,existing.cookie)).data.linked);
  await redeem(issued.token,outsider.cookie,undefined,404);
  assert.equal((await query("SELECT count(*) AS n FROM wpu_event_passport_claim_audit WHERE action='claim' AND player_key=?",sharedLead.key))[0].n,1);
  let claimed=await passport(existing.cookie);
  assert.equal(claimed.playerCode,before.playerCode);
  assert.equal(claimed.sportingRecord.records.length,2);
  assert.equal(claimed.sportingRecord.seasons.length,0);
  assert.ok(claimed.sportingRecord.records.every(r=>!r.award));

  const d=await issue(duplicate,"claim-existing@solo.wpu.test");
  const duplicateReview=await redeem(d.token,existing.cookie);
  await redeem(d.token,existing.cookie,duplicateReview.data.review,409);
  assert.equal((await passport(existing.cookie)).sportingRecord.records.length,2);

  const other=await issue(partner);
  const newAccount=await signIn("claim-new","New Passport",21);
  const newReview=await redeem(other.token,newAccount.cookie);
  assert.equal(newReview.data.results.length,1);
  await redeem(other.token,outsider.cookie,newReview.data.review,409);
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const {verifyClaimBrowser}=await import("./external-roster-browser.mjs");
    await verifyClaimBrowser({base,cookie:newAccount.cookie,token:other.token});
  }else await redeem(other.token,newAccount.cookie,newReview.data.review);
  assert.equal((await passport(newAccount.cookie)).sportingRecord.records[0].partner,"Imported Lead 0");

  const candidate=forName("Imported Partner 1");
  const expired=await issue(candidate);
  await query("UPDATE wpu_event_passport_claims SET expires_at=unixepoch()-1 WHERE player_key=?",candidate.key);
  await redeem(expired.token,newAccount.cookie,undefined,404);
  const replaceItem=(await listClaims()).find(p=>p.key===candidate.key);
  const replacement=await issue(replaceItem);
  assert.notEqual(replacement.token,expired.token);
  await redeem(expired.token,newAccount.cookie,undefined,404);

  await load(doubles);
  const final=current.state.matches.filter(m=>m.stage==="knockout").at(-1);
  const oldRecord=claimed.sportingRecord.records.find(r=>r.divisionId===doubles.id);
  const baseline=await ranking();
  assert.equal(baseline.draft,null);
  const find=(edition,name)=>edition.pairs.flatMap(x=>x.players).find(x=>x.name===name);
  assert.equal(find(baseline.current,"Imported Lead 0").state,"counts");
  assert.equal(find(baseline.current,"Imported Partner 0").state,"counts");
  assert.equal(find(baseline.current,"Manual Partner").state,"pending");
  const champ=current.state.pairs[final.a].label;
  assert.equal(baseline.current.pairs.find(x=>x.label===champ).players[0].points,75);
  await act(doubles,"score",{match:final.id,outcome:{kind:"score",a:5,b:11},reason:"Verify correction reaches the same Passport record"});
  assert.deepEqual(current.roundPoints.entries[final.a].now,{label:"Runner-up",points:53});
  assert.deepEqual(current.roundPoints.entries[final.b].now,{label:"Champion",points:75});
  assert.equal((await passport(existing.cookie)).sportingRecord.records.find(r=>r.divisionId===doubles.id).revision,oldRecord.revision);
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const {verifyRankingBrowser}=await import("./external-roster-browser.mjs");
    await verifyRankingBrowser({base,organiser,title:draft.title,division:doubles.id});
  }
  const staged=await ranking();
  assert.deepEqual(staged.current,baseline.current);
  assert.equal(staged.draft.pairs.find(p=>p.label===champ).players[0].points,53);
  await act(doubles,"publish",{confirmed:true});
  const corrected=await ranking();
  assert.equal(corrected.draft,null);
  assert.equal(corrected.current.pairs.find(p=>p.label===champ).players[0].points,53);
  await act(doubles,"publish",{confirmed:true});
  assert.deepEqual(await ranking(),corrected);
  assert.equal(current.provisionalPublications.length,0);
  claimed=await passport(existing.cookie);
  assert.equal(claimed.sportingRecord.records.length,2);
  assert.ok(claimed.sportingRecord.records.find(r=>r.divisionId===doubles.id).revision>oldRecord.revision);

  const linked=(await listClaims()).find(p=>p.key===partner.key);
  await post(adminClaims,{action:"revoke",event:event.id,player:partner.key,revision:linked.revision,reason:"Verified organiser retraction test"});
  assert.equal((await passport(newAccount.cookie)).sportingRecord.records.length,0);
  assert.equal(find((await ranking()).current,"Imported Partner 0").state,"pending");
  await redeem(other.token,newAccount.cookie,undefined,404);
  assert.ok((await request("/events/"+event.slug+"/results/"+doubles.id)).data.includes("Imported Lead"));
  assert.ok((await query("SELECT count(*) AS n FROM wpu_event_passport_claim_audit WHERE action='revoke' AND person_id IS NOT NULL"))[0].n===1);
  console.log("Passport claims: existing and new Passport, shared singles/doubles, separate partners, replay, wrong account, duplicate division, expiry, correction and audited retraction verified.");
  delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const historical=new Date(Date.now()-7*86400000).toISOString().slice(0,10);
    const division={...doubles,id:randomUUID(),capacity:13};
    const {data:{event:boardEvent}}=await post(studio,{action:"create",organisation,draft:{...draft,
      title:"Manshi Board Fixture",date:historical,divisions:[division]}},201);
    env.WPU_EXTERNAL_ROSTER_EVENT_ID=boardEvent.id;
    try{
      await post(studio,{action:"publish",id:boardEvent.id,revision:boardEvent.revision});
      const csv="first_name,last_name,gender,date_of_birth,player_id,team_id\n"+Array.from({length:13},(_,i)=>
        "Alpha,Pair "+(i+1)+",male,,alpha-"+i+",pair-"+i+"\nBeta,Pair "+(i+1)+",female,,beta-"+i+",pair-"+i).join("\n");
      const input={event:boardEvent.id,division:division.id,csv};
      const {data:{receipt}}=await post(entries,{...input,action:"preview-external"});
      await post(entries,{...input,action:"import-external",receipt});
      const args={event:boardEvent.id,division:division.id,entrantKind:"doubles"};
      const {data:{run:open}}=await request(run+"?"+new URLSearchParams(args),{cookie:organiser});
      const {data:{run:checked}}=await post(run,{...args,action:"check-in",revision:open.revision,ids:open.candidates.map(c=>c.id)});
      const {data:{run:locked}}=await post(run,{...args,action:"lock",revision:checked.revision,poolCount:4});
      assert.equal(locked.state.matches.length,15);
      const completed=locked.state.matches[0].id;
      await post(run,{...args,action:"score",revision:locked.revision,match:completed,outcome:{kind:"score",a:11,b:4},completedResult:true,confirmCompletedResult:true});
      const plan=defaultPlan(historical);
      plan.timing={minutes:20,rest:10};
      await post(studio+"/schedule",{event:boardEvent.id,revision:0,book:{plans:[plan]}});
      const {verifyManshiCourtBoard}=await import("./external-roster-browser.mjs");
      await verifyManshiCourtBoard({base,organiser,event:boardEvent.id});
      const {data:{run:actual}}=await request(run+"?"+new URLSearchParams(args),{cookie:organiser});
      assert.equal(actual.state.matches.filter(m=>m.court&&m.time).length,14);
      assert.deepEqual(actual.state.matches.find(m=>m.id===completed).outcome,{kind:"score",a:11,b:4});
      console.log("Manshi court board passed: 14 real fixture bookings, phone court switching, one move, and a confirmed historic-day delay.");
    }finally{delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;}
  }
  await verifyWholeEventSchedule({post,request,env,organisation,organiser,draft,singles,doubles,date});
  await post(entries,command(singles,soloCsv),404);
  await load(singles);
  assert.notEqual(current.publishedRevision,null);
  const external={...singles,id:randomUUID(),name:"Organiser Entries",format:"round-robin"};
  const registered={...external,id:randomUUID(),name:"Passport Entries"};
  const {data:{event:prepared}}=await post(studio,{action:"create",organisation,
    draft:{...draft,title:"Mixed Entry QA",divisions:[external,registered]}},201);
  env.WPU_EXTERNAL_ROSTER_EVENT_ID=prepared.id;
  const {data:{event:joint}}=await post(studio,{action:"publish",id:prepared.id,revision:prepared.revision});
  const imported={action:"preview-external",event:joint.id,division:external.id,
    csv:"first_name,last_name,gender,date_of_birth,player_id,team_id\nExisting,Passport,,,link-a,\nNew,Passport,,,link-b,\nOutside,Player,,,link-c,\nWithout,Passport,,,unknown,"};
  const {data:{receipt}}=await post(entries,imported);
  await post(entries,{...imported,action:"import-external",receipt});
  const settings={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:"organiser@solo.wpu.test",terms:"Fictional pilot."};
  const register={event:joint.id,division:registered.id};
  const {data:{setup}}=await post(entries,{...register,action:"save-setup",settings,setupRevision:0,eventRevision:joint.revision});
  await post(entries,{...register,action:"open",setupRevision:setup.revision});
  await post(entries,{...imported,division:registered.id},409);
  const fourth=await signIn("fourth-entry-source","Fourth Member",24);
  const actors=[existing,newAccount,outsider,fourth];
  for(const actor of actors){
    const body={event:joint.slug,division:registered.id};
    await request("/api/events/entries",{cookie:actor.cookie,body:{...body,action:"birthDate",birthDate:"1990-01-01"}});
    assert.equal((await request("/api/events/entries",{cookie:actor.cookie,body:{...body,action:"enter"}})).data.entry.status,"confirmed");
  }
  const openedPath=await request("/events/"+joint.slug+"/enter/"+registered.id);
  assert.match(openedPath.data,/Passport Entries/);
  await request("/events/"+joint.slug+"/enter/"+external.id,{status:404});
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",joint.id,registered.id);

  const externalPath=entries+"?"+new URLSearchParams({event:joint.id,division:external.id,view:"external-roster"});
  const codes=await Promise.all(actors.map(async actor=>(await passport(actor.cookie)).playerCode));
  const names=[["Existing","Passport"],["New","Passport"],["Outside","Player"]];
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const {verifyMixedEntriesBrowser}=await import("./external-roster-browser.mjs");
    await verifyMixedEntriesBrowser({base,organiser,title:joint.draft.title,code:codes[0]});
  }
  for(const [i,[firstName,lastName]] of names.entries()){
    const {data:roster}=await request(externalPath,{cookie:organiser});
    const entry=roster.entries.find(e=>e.label===firstName+" "+lastName);
    if(entry.players[0].passportCode)continue;
    const set={event:joint.id,division:external.id,action:"save-external",version:roster.version,entry:entry.id};
    const prepare=passportCode=>({...set,players:[{firstName,lastName,gender:"",birthDate:"",passportCode}]});
    if(i===1)await post(entries,prepare(codes[3]),422);
    await post(entries,prepare(codes[i]));
  }
  const linkedRoster=(await request(externalPath,{cookie:organiser})).data;
  assert.ok(linkedRoster.entries.find(e=>e.label==="New Passport").players[0].passportCode);
  assert.doesNotMatch(JSON.stringify(linkedRoster),/"person"/);
  const {data:{roster:mixedRehearsal}}=await request(entries+"?"+new URLSearchParams({event:joint.id,view:"rehearsal"}),{cookie:organiser});
  assert.equal(mixedRehearsal.entries.find(e=>e.division===external.id&&e.players[0].label==="Existing Passport").players[0].id,
    mixedRehearsal.entries.find(e=>e.division===registered.id&&e.players[0].label==="Existing Passport").players[0].id);

  const nativeIds={event:joint.id,division:registered.id,entrantKind:"singles"};
  let native=(await request(run+"?"+new URLSearchParams(nativeIds),{cookie:organiser})).data.run;
  const saveNative=async(action,args={})=>{native=(await post(run,{...nativeIds,revision:native.revision,action,...args})).data.run;};
  await saveNative("check-in",{ids:native.candidates.map(c=>c.id)});
  await saveNative("lock");
  await saveNative("schedule",{start:"09:00",minutes:15,courts:["Court 1"]});
  const ids={event:joint.id,division:external.id,entrantKind:"singles"};
  let state=(await request(run+"?"+new URLSearchParams(ids),{cookie:organiser})).data.run;
  const saveRun=async(action,args={})=>{state=(await post(run,{...ids,revision:state.revision,action,...args})).data.run;};
  await saveRun("check-in",{ids:state.candidates.map(c=>c.id)});
  await saveRun("lock");
  await saveRun("schedule",{start:"11:00",minutes:15,courts:["Court 1"]});
  const matchNames=(s,m)=>[m.a,m.b].map(i=>s.state.pairs[i].label);
  const unknown=m=>matchNames(state,m).includes("Without Passport");
  const known=state.state.matches.find(m=>!unknown(m));
  const cross=native.state.matches.find(m=>matchNames(native,m).some(n=>matchNames(state,known).includes(n)));
  const distinct=native.state.matches.find(m=>matchNames(native,m).every(n=>!matchNames(state,known).includes(n)));
  const move=(m,time)=>({event:joint.id,division:external.id,entrantKind:"singles",revision:state.revision,
    action:"match-court",match:m.id,court:"Court 2",time,minutes:15,shiftLater:false,confirmed:true});
  assert.match((await post(run,move(known,cross.time),422)).data.error,/player.*another match|needs more rest/i);
  assert.match((await post(run,move(state.state.matches.find(unknown),distinct.time),422)).data.error,/Unlinked organiser players/);
  state=(await post(run,move(known,distinct.time))).data.run;
  await saveNative("start-match",{match:cross.id});
  await post(run,{...ids,revision:state.revision,action:"start-match",match:known.id},422);
  await saveNative("score",{match:cross.id,outcome:{kind:"score",a:11,b:6}});
  for(const m of native.state.matches.filter(m=>!m.outcome))await saveNative("score",{match:m.id,outcome:{kind:"score",a:11,b:6}});
  await saveNative("publish",{confirmed:true});

  for(const m of state.state.matches)await saveRun("score",{match:m.id,outcome:{kind:"score",a:11,b:6}});
  await saveRun("publish",{confirmed:true});
  const eventCloseout=async()=>(await request(run+"?"+new URLSearchParams({event:joint.id,view:"event-closeout"}),{cookie:organiser})).data.closeout;
  const close=async()=>(await post(run,{event:joint.id,action:"sign-event-closeout",basis:(await eventCloseout()).basis,confirmed:true})).data.closeout;
  assert.equal((await close()).status,"closed");
  await saveRun("score",{match:state.state.matches.at(-1).id,outcome:{kind:"score",a:6,b:11},reason:"Independent closeout regression"});
  assert.equal((await eventCloseout()).status,"needs-review");
  await saveRun("publish",{confirmed:true});
  assert.equal((await close()).receipt.edition,2);
  const claimPlayer=(await request(adminClaims+"?"+new URLSearchParams({event:joint.id}),{cookie:organiser})).data.players.find(p=>p.name==="New Passport");
  const link=(await post(adminClaims,{event:joint.id,action:"issue",player:claimPlayer.key,revision:claimPlayer.revision,checkedInPerson:true})).data;
  await redeem(link.token,fourth.cookie,undefined,403);
  const jointReview=(await redeem(link.token,newAccount.cookie)).data;
  await redeem(link.token,newAccount.cookie,jointReview.review);
  const sporting=(await passport(newAccount.cookie)).sportingRecord.records.find(r=>r.eventSlug===joint.slug&&r.divisionId===external.id);
  assert.equal(sporting?.revision,state.publishedRevision);
  assert.equal((await eventCloseout()).status,"closed");
  delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;
  console.log("Mixed entry ran end to end with cross-court clash protection, declared identity matching, sign-off, correction and claim.");
  // Keep the legacy pilot cases above, then install the same additive private
  // roster schema used by the organiser editor in production.
  const {unstable_splitSqlQuery}=await import("wrangler");
  for(const file of ["event-archive-v1","private-roster-v1"]){
    const sql=readFileSync(new URL("../database/wpu-"+file+".sql",import.meta.url),"utf8");
    for(const statement of unstable_splitSqlQuery(sql))if(statement.trim())await query(statement);
  }
  const {data:{event:unified}}=await post(studio,{action:"create",organisation,
    draft:{...draft,title:"Universal Roster QA",divisions:[doubles]}},201);
  env.WPU_EXTERNAL_ROSTER_EVENT_ID=unified.id;
  const search=(q,cookie=organiser,status=200)=>request(entries+"?"+new URLSearchParams({event:unified.id,division:doubles.id,view:"passport-search",q}),{cookie,status});
  const player=await signIn("roster-discovery","Searchable Practice",60);
  const code=(await passport(player.cookie)).playerCode;
  assert.equal((await passport(player.cookie)).visibility,"private");
  assert.deepEqual((await search("searchable")).data.players,[{code,name:"Searchable Practice"}]);
  assert.deepEqual((await search(code.toLowerCase())).data.players,[{code,name:"Searchable Practice"}]);
  await search(code,outsider.cookie,404);
  await search("Searchable",outsider.cookie,404);
  await search("Searchable",null,401);
  await search("%_",organiser,422);
  await query("UPDATE wpu_persons SET gender='male',birth_date='1990-01-01' WHERE id=(SELECT person_id FROM wpu_player_profiles WHERE public_player_code=?)",code);
  const rosterPath=entries+"?"+new URLSearchParams({event:unified.id,division:doubles.id,view:"external-roster"});
  const roster=async()=>(await request(rosterPath,{cookie:organiser})).data;
  const savePair=async(players,status=200)=>post(entries,{action:"save-external",event:unified.id,division:doubles.id,version:(await roster()).version,players},status);
  if(process.env.WPU_QA_EXTERNAL_BROWSER==="1"){
    const {verifyUniversalRosterBrowser}=await import("./external-roster-browser.mjs");
    await verifyUniversalRosterBrowser({base,organiser,event:unified.id,division:doubles.name});
  }else await savePair([{selectedPassportCode:code},person("Manual","Partner","female")]);
  const saved=await roster();
  assert.equal(saved.entries[0].players[0].passportCode,code);
  assert.equal((await passport(player.cookie)).visibility,"private");
  assert.equal(saved.entries[0].players[0].details,undefined);
  assert.equal(saved.entries[0].players[1].details.gender,"female");
  await savePair([{selectedPassportCode:code},person("Other","Partner","female")],422);
  const batch={...command(doubles,pairCsv),event:unified.id};
  const {data:previewBatch}=await post(entries,batch);
  await post(entries,{...batch,action:"import-external",receipt:previewBatch.receipt});
  assert.equal((await roster()).entries.length,4);
  assert.equal((await query("SELECT published_revision FROM wpu_studio_events WHERE id=?",unified.id))[0].published_revision,null);
  delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;
  console.log("Universal roster: scoped name and ID lookup, mixed Passport/manual pair, private eligibility, duplicates and import all passed.");
  console.log("External roster test passed: preview, atomic retries, shared participant conflicts, unclaimed singles and doubles through verified publication, no WPU sign-ups or ranking credits. Manual entry, scoped edits, mixed-source pairs, category and age checks and draw locks passed.");
}

async function verifyWholeEventSchedule({post,request,env,organisation,organiser,draft,singles,doubles,date}){
  const studio="/api/event-studio",run=studio+"/run";
  const sizes=[8,16,16,14];
  const divisions=[singles,doubles,doubles,doubles].map((division,i)=>({...division,id:randomUUID(),capacity:sizes[i],name:"Scheduling Division "+(i+1)}));
  const {data:{event}}=await post(studio,{action:"create",organisation,draft:{...draft,title:"Three-day schedule test cup",divisions}},201);
  const previous=env.WPU_EXTERNAL_ROSTER_EVENT_ID;
  env.WPU_EXTERNAL_ROSTER_EVENT_ID=event.id;
  const act=(action,rest={},status=200)=>post(run,{event:event.id,action,...rest},status);
  try{
    await post(studio,{action:"publish",id:event.id,revision:event.revision});
    const definitions=divisions.map((division,i)=>({division:division.id,event:event.id,entrantKind:i===0?"singles":"doubles"}));
    const read=async args=>(await request(run+"?"+new URLSearchParams(args),{cookie:organiser})).data.run;
    for(const [i,args] of definitions.entries()){
      const csv="first_name,last_name,gender,date_of_birth,player_id,team_id\n"+Array.from({length:sizes[i]},(_,n)=>{
        const key=n<2?"shared-"+n:"division-"+i+"-"+n;
        return "Test,Player "+key+",male,,"+key+","+(i?"pair-"+n+"\nTest,Partner "+i+"-"+n+",female,,partner-"+i+"-"+n+",pair-"+n:"");
      }).join("\n");
      const {data:{receipt}}=await post(studio+"/entries",{...args,action:"preview-external",csv});
      await post(studio+"/entries",{...args,action:"import-external",csv,receipt});
      const open=await read(args);
      const {data:{run:checked}}=await act("check-in",{...args,revision:open.revision,ids:open.candidates.map(c=>c.id)});
      await act("lock",{...args,revision:checked.revision,poolCount:4});
    }
    const days=[0,1,2].map(offset=>new Date(Date.parse(date)+offset*86400000).toISOString().slice(0,10));
    const courts=Array.from({length:8},(_,i)=>({id:"court-"+(i+1),name:"Court "+(i+1)}));
    const rules=divisions.map((division,i)=>({division:division.id,days:[days[Math.min(i,2)]],preferred:"",size:sizes[i],
      start:480,end:1080,minutes:20,rest:15,split:false}));
    const save=async (revision,constrained)=>post(studio+"/schedule",{event:event.id,revision,book:{plans:[{
      ...defaultPlan(date),days,courts,rules,timing:{minutes:20,rest:15},
      windows:days.flatMap((day,i)=>courts.slice(0,constrained&&i===2?1:8).map(court=>({date:day,court:court.id,start:480,end:constrained&&i===2?500:1080}))),
    }]}});
    const {data:first}=await save(0,true);
    const {data:partial}=await act("suggest-court-plan",{date,wholeEvent:true});
    assert.ok(partial.remaining>0);
    assert.ok(partial.waiting.some(match=>match.reason));
    assert.ok(partial.capacity.some(player=>player.entered===4&&player.recommended<4));
    await save(first.revision,false);
    const {data:complete}=await act("suggest-court-plan",{date,wholeEvent:true});
    assert.equal(complete.remaining,0);
    assert.equal(complete.moves.length,98);
    assert.deepEqual(new Set(complete.moves.map(move=>move.date)),new Set(days));
    assert.ok(complete.capacity.some(player=>player.entered===4&&player.recommended===4));
    for(const day of days){
      const bookings=complete.moves.filter(move=>move.date===day);
      for(const match of bookings)for(const other of bookings.filter(item=>item.id>match.id&&item.courtId===match.courtId)){
        const minute=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
        assert.ok(Math.abs(minute(match.time)-minute(other.time))>=20);
      }
    }
    await act("event-court-plan",{moves:complete.moves,basis:complete.basis,receipt:complete.preview.receipt,confirmed:true});
    const args=definitions[0];
    let current=await read(args);
    const reservations=current.state.matches.filter(match=>match.stage==="knockout");
    assert.equal(reservations.length,7);
    assert.ok(reservations.every(match=>match.a===-1&&match.time&&match.courtId));
    for(const match of current.state.matches.filter(match=>match.stage!=="knockout")){
      ({data:{run:current}}=await act("score",{...args,revision:current.revision,match:match.id,
        outcome:{kind:"score",a:11,b:4},completedResult:true,confirmCompletedResult:true}));
    }
    ({data:{run:current}}=await act("lock-knockout",{...args,revision:current.revision,mode:"crossover",confirmed:true}));
    const official=current.state.matches.filter(match=>match.stage==="knockout");
    assert.equal(official.length,7);
    assert.ok(official.filter(match=>match.round===1).every(match=>match.a>=0&&match.b>=0));
    const slot=({id,courtId,date,time})=>({id,courtId,date,time});
    assert.deepEqual(official.map(slot),reservations.map(slot));
    const firstRound=official.find(match=>match.round===1);
    const later=official.find(match=>match.round===2);
    const {data:board}=await request(run+"?"+new URLSearchParams({event:event.id,view:"schedule"}),{cookie:organiser});
    const rejected=await act("event-court-plan",{basis:board.basis,preview:true,
      moves:[{id:args.division+":"+firstRound.id,courtId:firstRound.courtId,date:later.date,time:later.time}]},422);
    assert.match(rejected.data.error,/rounds in order/);
    ({data:{run:current}}=await act("score",{...args,revision:current.revision,match:firstRound.id,
      outcome:{kind:"score",a:11,b:4},completedResult:true,confirmCompletedResult:true}));
    const semi=current.state.matches.find(match=>match.round===2&&match.stage==="knockout"&&(match.a>=0||match.b>=0));
    assert.ok(semi);
    assert.deepEqual(slot(semi),slot(reservations.find(match=>match.id===semi.id)));
    console.log("Whole-event schedule: three days, four divisions, 94 unique players, 98 bookings, player capacity, incomplete windows and stable knockout slots verified.");
  }finally{if(previous)env.WPU_EXTERNAL_ROSTER_EVENT_ID=previous;else delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;}
}
