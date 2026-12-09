import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {newDivision} from "../src/lib/events/competition.ts";
import {emptyDraft} from "../src/lib/events/model.ts";

export async function verifyExternal({request,signIn,organiser,organisation,query,reopen,base}){
  const studio="/api/event-studio",entries=studio+"/entries",run=studio+"/run";
  const post=(path,body,status=200)=>request(path,{cookie:organiser,body,status});
  const singles={...newDivision("singles",randomUUID(),[]),name:"External Singles",format:"pools",capacity:4};
  const doubles={...newDivision("doubles",randomUUID(),[singles]),name:"External Doubles",format:"pools",capacity:4};
  const men={...newDivision("mens-singles",randomUUID(),[]),name:"External Men",format:"round-robin",capacity:4};
  const masters={...men,id:randomUUID(),name:"External Men 35+",minimumAge:35};
  const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const draft={...emptyDraft(),title:"External Roster Test Cup",date,timezone:"Asia/Singapore",venue:"Practice Courts",divisions:[singles,doubles,men,masters]};
  const {data:{event:created}}=await post(studio,{action:"create",organisation,draft},201);
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  const header="player_id,player_name,team_id\n";
  const soloCsv=header+Array.from({length:4},(_,i)=>"lead-"+i+",Imported Lead "+i+",").join("\n");
  const pairCsv=header+Array.from({length:3},(_,i)=>"lead-"+i+",Imported Lead "+i+",pair-"+i+"\npartner-"+i+",Imported Partner "+i+",pair-"+i).join("\n");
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
  await post(entries,command(doubles,pairCsv.replace("Imported Lead 0","Different Lead")),422);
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
  const added=working.entries.find(e=>e.label.includes("Manual Parner"));
  assert.ok(added);
  await post(entries,save(doubles,working.version,[manual[0],person("Manual","Partner","female","1994-03-18")],{entry:added.id}));
  working=(await editor(doubles)).data;
  assert.ok(working.entries.find(e=>e.id===added.id).label.includes("Manual Partner"));
  assert.equal(working.entries.length,4);
  assert.equal((await post(entries,body)).data.duplicate,true);
  assert.equal(await count("wpu_event_external_rosters"),2);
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
  const options=d=>({event:event.id,division:d.id,entrantKind:d.kind});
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
  await reopen();
  for(const d of [singles,doubles]){
    await load(d);
    for(const m of [...current.state.matches])await act(d,"score",{match:m.id,outcome:{kind:"score",a:11,b:5}});
    await act(d,"lock-knockout",{confirmed:true,mode:"random"});
    await act(d,"schedule",{stage:"knockout",start:d===singles?"15:00":"17:00",minutes:15,courts:["Court 1","Court 2"]});
    for(const m of current.state.matches.filter(m=>m.stage==="knockout"))await act(d,"score",{match:m.id,outcome:{kind:"score",a:11,b:6}});
    await act(d,"publish",{confirmed:true});
    assert.equal(current.provisionalPublications.length,0);
    const published=await request("/events/"+event.slug+"/results/"+d.id);
    assert.match(published.data,/Imported Lead/);
    assert.doesNotMatch(published.data,/external:[a-f0-9]{64}|lead-0|1994-03-18|birthDate/);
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
  delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;
  await post(entries,command(singles,soloCsv),404);
  await load(singles);
  assert.notEqual(current.publishedRevision,null);
  console.log("External roster test passed: preview, atomic retries, shared participant conflicts, unclaimed singles and doubles through verified publication, no WPU sign-ups or ranking credits. Manual entry, scoped edits, mixed-source pairs, category and age checks and draw locks passed.");
}
