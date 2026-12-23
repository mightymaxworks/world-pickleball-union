import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { newDivision } from "../src/lib/events/competition.ts";
import { emptyDraft } from "../src/lib/events/model.ts";

const studio="/api/event-studio";
const path=studio+"/run";
const win=(m,sideIndex)=>({kind:"score",a:m.a===sideIndex?11:7,b:m.b===sideIndex?11:7});
const reverse=(o)=>({kind:"score",a:o.b,b:o.a});

export async function verifySingles({request,signIn,organiser,organisation,query,reopen}){
  const make=(kind,name,format,capacity,age)=>({...newDivision(kind,randomUUID(),[]),name,format,capacity,...(age?{minimumAge:age}:{})});
  const men=make("mens-singles","Men’s Singles 35+", "round-robin",6,35);
  const women=make("womens-singles","Women’s Singles", "pools",8);
  const open=make("singles","Open Singles","round-robin",4);
  const doubles=make("doubles","Open Doubles","round-robin",4);
  const sections=[men,women,open,doubles];
  const date=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
  const draft={...emptyDraft(),title:"Singles Acceptance Cup",date,timezone:"Asia/Singapore",venue:"Test Arena",divisions:sections};
  const {data:{event:created}}=await request(studio,{cookie:organiser,status:201,body:{action:"create",organisation,draft}});
  const {data:{event}}=await request(studio,{cookie:organiser,body:{action:"publish",id:created.id,revision:created.revision}});
  const inboxPilot=process.env.WPU_QA_INBOX==="1";
  // Isolated native D1 only: explicitly enroll this newly created synthetic
  // tournament. The production adapter enrolls only new reserved pilots.
  if(inboxPilot)await query("INSERT INTO wpu_player_inbox_scopes(event_id) VALUES(?)",event.id);
  const inbox=async(cookie,status=200)=>(await request("/api/passport/inbox",{cookie,status})).data;
  const setup={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:"organiser@solo.wpu.test",terms:"Synthetic test entries."};
  for(const d of sections){
    const meta={event:event.id,division:d.id};
    const {data}=await request(studio+"/entries",{cookie:organiser,body:{...meta,action:"save-setup",setupRevision:0,eventRevision:event.revision,settings:setup}});
    await request(studio+"/entries",{cookie:organiser,body:{...meta,action:"open",setupRevision:data.setup.revision}});
  }
  const enter=(cookie,division,action,extra={},status=200)=>request("/api/events/entries",{
    cookie,status,body:{action,event:event.slug,division:division.id,...extra},
  });
  async function passport(alias,name,index,division,birthDate,checkMissing=false){
    const {cookie}=await signIn(alias,name,index);
    if(checkMissing)await enter(cookie,division,"enter",{},422);
    await enter(cookie,division,"birthDate",{birthDate});
    return {cookie,name};
  }
  async function register(player,division){
    const {data:{entry}}=await enter(player.cookie,division,"enter");
    assert.equal(entry.status,"confirmed");
    assert.equal(entry.invite,undefined);
    assert.equal((await query("SELECT partner_id FROM wpu_event_entries WHERE id=?",entry.id))[0].partner_id,null);
    return {...player,id:entry.id};
  }
  const adults=[];
  for(let i=0;i<3;i++){
    const player=await passport("singles-men-"+i,"Mens Entrant"+i,20+i*2,men,"1980-01-01",i===0);
    adults.push(await register(player,men));
  }
  const young=await passport("singles-young","Young Entrant",26,men,"2005-01-01");
  await enter(young.cookie,men,"enter",{},422);
  const womenEntries=[];
  for(let i=0;i<8;i++){
    const player=await passport("singles-women-"+i,"Womens Entrant"+i,31+i*2,women,"1985-01-01");
    womenEntries.push(await register(player,women));
  }
  await enter(adults[0].cookie,women,"enter",{},422);
  await enter(womenEntries[0].cookie,men,"enter",{},422);
  const openEntries=[];
  for(const player of [adults[0],womenEntries[0],young])openEntries.push(await register(player,open));

  for(const [a,b] of [[adults[0],womenEntries[0]],[adults[1],womenEntries[1]],[adults[2],womenEntries[2]]]){
    const {data:{entry}}=await enter(a.cookie,doubles,"enter");
    await enter(b.cookie,doubles,"accept",{invite:entry.invite});
  }

  // Exercise the actual session-bound updates endpoint on the same isolated
  // database as the native entries. No fake browser feed or real WPU records.
  const updateFeed=async cookie=>{
    const {data}=await request("/api/passport/updates",{cookie});
    assert.equal(data.version,1);
    assert.ok(Array.isArray(data.updates));
    return data.updates;
  };
  const updateFor=async (cookie,d)=>(await updateFeed(cookie)).find(u=>u.key===event.slug+"/"+d.id);
  await request("/api/passport/updates",{status:401});
  const alice=adults[0],partner=womenEntries[0];
  const aliceUpdates=await updateFeed(alice.cookie);
  assert.deepEqual(new Set(aliceUpdates.map(u=>u.key)),new Set([men,open,doubles].map(d=>event.slug+"/"+d.id)));
  assert.equal((await updateFor(alice.cookie,men)).kind,"confirmed");
  assert.equal((await updateFor(partner.cookie,doubles)).kind,"confirmed","Actual doubles partner receives her own entry update");
  assert.equal(await updateFor(partner.cookie,men),undefined,"A different person's singles entry is private");
  assert.equal(await updateFor(young.cookie,doubles),undefined);
  assert.deepEqual(await updateFeed(organiser),[],"Organiser role alone grants no player messages");
  if(inboxPilot){
    await inbox(undefined,401);
    const a=await inbox(alice.cookie),b=await inbox(partner.cookie);
    assert.equal(a.version,1);assert.equal(a.unread,a.notices.length);
    assert.ok(a.notices.some(n=>n.kind==="confirmed"&&n.division.en===men.name));
    assert.ok(b.notices.some(n=>n.kind==="confirmed"&&n.division.en===doubles.name));
    const singles=a.notices.find(n=>n.kind==="confirmed"&&n.division.en===men.name);
    assert.ok(singles&&/^[a-f0-9]{32}$/.test(singles.id));
    await request("/api/passport/inbox",{cookie:partner.cookie,body:{id:singles.id},status:404});
    await request("/api/passport/inbox",{cookie:organiser,body:{id:singles.id},status:404});
    await request("/api/passport/inbox",{cookie:alice.cookie,body:{id:singles.id,person:"other"},status:400});
    await request("/api/passport/inbox",{cookie:alice.cookie,body:{id:singles.id}});
    await request("/api/passport/inbox",{cookie:alice.cookie,body:{id:singles.id}});
    assert.equal((await inbox(alice.cookie)).unread,a.unread-1);
    const second=await signIn("singles-men-0",alice.name,70);
    assert.equal((await inbox(second.cookie)).notices.find(n=>n.id===singles.id).read,true,"Same account's second session retains read receipt");
    assert.equal((await inbox(partner.cookie)).unread,b.unread);
    assert.deepEqual((await inbox(organiser)).notices,[]);
    assert.doesNotMatch(JSON.stringify(a),/person_id|entry_id|state_json|checkout_ref/);
  }
  const getPath=(d,kind)=>path+"?"+new URLSearchParams({event:event.id,...(d?{division:d.id}:{}),...(kind?{entrantKind:kind}:{})});
  const resPath=d=>"/events/"+event.slug+"/results/"+d.id;
  assert.deepEqual((await request(getPath(),{cookie:organiser})).data.divisions.map(d=>d.id),[doubles.id],"Unqualified API listing remains doubles-only.");
  assert.equal((await request(getPath(undefined,"singles"),{cookie:organiser})).data.divisions.length,3);
  await request(getPath(men),{cookie:organiser,status:404});
  await request(getPath(men,"singles"),{cookie:adults[0].cookie,status:404});
  const runs={};
  async function load(d){
    const {data:{run}}=await request(getPath(d,d===doubles?"doubles":"singles"),{cookie:organiser});
    runs[d.id]=run;
    return run;
  }
  async function act(d,action,extra={},status=200){
    const {data}=await request(path,{status,cookie:organiser,body:{action,event:event.id,division:d.id,
      entrantKind:d===doubles?"doubles":"singles",revision:runs[d.id].revision,...extra}});
    if(data.run)runs[d.id]=data.run;
    return data;
  }
  for(const [d,expected] of [[men,adults],[women,womenEntries],[open,openEntries]]){
    const run=await load(d);
    assert.equal(run.entrantKind,"singles");
    assert.deepEqual(new Set(run.candidates.map(e=>e.label)),new Set(expected.map(e=>e.name)));
    assert.ok(run.candidates.every(e=>!e.label.includes(" / ")));
    await act(d,"check-in",{ids:run.candidates.map(e=>e.id)});
    await act(d,"lock",{advance:2},409);
    await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",event.id,d.id);
    await act(d,"lock",{advance:2});
  }
  const menMatches=runs[men.id].state.matches, womensPools=runs[women.id].state.pools;
  assert.equal(menMatches.length,3);
  assert.equal(womensPools.groups.length,2);
  assert.equal(runs[women.id].state.matches.length,12);
  await act(men,"schedule",{start:"09:00",minutes:15,courts:["Court 1"]});
  // Distinct singles players have no placeholder/shared partner, so these coexist.
  await act(women,"schedule",{start:"09:00",minutes:15,courts:["Court 2","Court 3","Court 4","Court 5"]});
  await act(open,"schedule",{start:"12:00",minutes:15,courts:["Court 6"]});
  const pairs=await load(doubles);
  await act(doubles,"check-in",{ids:pairs.candidates.map(p=>p.id)});
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",event.id,doubles.id);
  await act(doubles,"lock");
  assert.match((await act(doubles,"schedule",{start:"09:00",minutes:15,courts:["Court 6"]},422)).error,/player/i);
  await act(doubles,"schedule",{start:"16:00",minutes:15,courts:["Court 1"]});
  const {data:{slots}}=await request(path+"?"+new URLSearchParams({event:event.id,view:"courts"}),{cookie:organiser});
  assert.ok(slots.some(s=>s.division===doubles.id&&s.time==="16:00"));
  assert.ok(slots.some(s=>s.division===men.id&&s.time==="09:00"));
  const stateM=runs[men.id].state,stateO=runs[open.id].state;
  const pM=stateM.pairs.findIndex(e=>e.id===adults[0].id),pO=stateO.pairs.findIndex(e=>e.id===openEntries[0].id);
  const matchM=stateM.matches.find(m=>[m.a,m.b].includes(pM)), matchO=stateO.matches.find(m=>[m.a,m.b].includes(pO));
  const publishedStage=(await query("SELECT json_extract(draft_json,'$._scheduleVisibility') AS stage FROM wpu_studio_events WHERE id=?",event.id))[0].stage;
  const nextUpdate=await updateFor(alice.cookie,men);
  if(publishedStage==="staged-v1"){
    assert.equal(nextUpdate.kind,"confirmed","Private fixtures do not become player updates");
    assert.equal(nextUpdate.match,undefined);
  }else{
    assert.ok(["scheduled","schedule-changed"].includes(nextUpdate.kind));
    assert.equal(nextUpdate.match.time,matchM.time);
    assert.equal(nextUpdate.match.court,matchM.court);
  }
  const blocked=await act(open,"match-court",{match:matchO.id,court:"Court 6",time:matchM.time,minutes:15,shiftLater:false,confirmed:true},422);
  assert.match(blocked.error,/player/i);

  for(const d of [men,women]){
    const saved=await load(d);
    assert.equal(saved.state.matches.every(m=>m.court&&m.time),true);
    assert.equal(saved.state.pairs.some(e=>typeof e.id!=="string"),false);
  }
  const named=({pairs},index)=>pairs[index].label;
  const record=async player=>(await request("/api/passport",{cookie:player.cookie})).data.passport.sportingRecord;
  const card=async(d)=>(await query("SELECT public_json,public_revision FROM wpu_tournament_runs WHERE event_id=? AND division_id=?",event.id,d.id))[0];
  async function publishAndCorrect(d,target,newWinner,previousWinner,locate){
    await request(resPath(d),{status:404});
    await act(d,"publish",{},422);
    await act(d,"publish",{confirmed:true});
    const first=await card(d);
    const participant=d.id===men.id?adults[0]:womenEntries[0];
    const resultUpdate=await updateFor(participant.cookie,d);
    assert.equal(resultUpdate.kind,"results","Current published result appears for actual participant");
    assert.equal(resultUpdate.href,resPath(d));
    if(inboxPilot){
      const received=(await inbox(participant.cookie)).notices;
      assert.ok(received.some(n=>n.kind==="results"&&n.division.en===d.name),"Native committed publication captured for the player");
    }
    assert.equal(await updateFor(d.id===men.id?womenEntries[0].cookie:adults[0].cookie,d),undefined);
    const result=JSON.parse(first.public_json);
    assert.equal(result.entrantKind,"singles");
    assert.equal(locate(result),previousWinner);
    assert.match((await request(resPath(d))).data,/Organiser-verified results/);
    const members=d.id===men.id?adults:womenEntries;
    const player=members.find(e=>e.name===result.pairs[previousWinner]);
    const published=await record(player);
    assert.equal(published.records.length,1);
    assert.equal(published.records[0].revision,first.public_revision);
    assert.equal(published.records[0].placement.place,1);
    assert.equal(published.records[0].partner,undefined);
    assert.equal(published.records[0].award,undefined);
    await act(d,"score",{match:target.id,outcome:reverse(target.outcome)},422);
    await act(d,"score",{match:target.id,outcome:reverse(target.outcome),reason:"Checked signed singles scorecard"});
    assert.equal(runs[d.id].corrections[0].reason,"Checked signed singles scorecard");
    assert.deepEqual(await card(d),first,"A private score correction must not republish.");
    assert.deepEqual(await record(player),published);
    await reopen();
    await load(d);
    assert.equal(runs[d.id].corrections[0].reason,"Checked signed singles scorecard");
    await act(d,"publish",{confirmed:true});
    const current=await card(d);
    const revised=JSON.parse(current.public_json);
    assert.equal(locate(revised),newWinner);
    assert.ok(current.public_revision>first.public_revision);
    assert.match((await request(resPath(d))).data,new RegExp(revised.pairs[newWinner]));
    if(inboxPilot){
      const received=(await inbox(participant.cookie)).notices.filter(n=>n.division.en===d.name);
      assert.ok(received.some(n=>n.kind==="results-corrected"&&!n.previous));
      assert.ok(received.some(n=>n.kind==="results"&&n.previous));
    }
    const updated=await record(player);
    assert.equal(updated.records.length,1);
    assert.equal(updated.records[0].placement.place,2);
    assert.equal(updated.records[0].revision,current.public_revision);
    assert.deepEqual(updated.seasons,[]);
  }
  await act(men,"publish",{confirmed:true},422);
  await act(men,"start-match",{match:stateM.matches[0].id});
  for(const m of runs[men.id].state.matches)await act(men,"score",{match:m.id,outcome:win(m,Math.min(m.a,m.b))});
  const decisive=runs[men.id].state.matches.find(m=>[m.a,m.b].includes(0)&&[m.a,m.b].includes(1));
  await publishAndCorrect(men,decisive,1,0,r=>r.standings[0].pair);

  await act(women,"lock-knockout",{confirmed:true},422);
  for(const m of runs[women.id].state.matches)await act(women,"score",{match:m.id,outcome:win(m,Math.min(m.a,m.b))});
  await act(women,"lock-knockout",{confirmed:true});
  await act(women,"schedule",{stage:"knockout",start:"14:00",minutes:15,courts:["Court 2","Court 3"]});
  const knockout=runs[women.id].state.matches.filter(m=>m.stage==="knockout");
  assert.equal(knockout.length,3);
  for(const {id} of knockout){
    const m=runs[women.id].state.matches.find(match=>match.id===id);
    assert.ok(named(runs[women.id].state,m.a)&&named(runs[women.id].state,m.b));
    await act(women,"start-match",{match:id});
    await act(women,"score",{match:id,outcome:win(m,m.a)});
  }
  const final=runs[women.id].state.matches.at(-1);
  const earlier=runs[women.id].state.matches.find(m=>m.stage==="knockout");
  await act(women,"score",{match:earlier.id,outcome:reverse(earlier.outcome),reason:"Late correction"},409);
  await publishAndCorrect(women,final,final.b,final.a,r=>r.final.winner);
  await request(resPath(open),{status:404});
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  env.WPU_SINGLES_RUN_ENABLED="false";
  await request(getPath(women,"singles"),{cookie:organiser,status:404});
  await act(women,"publish",{confirmed:true},404);
  assert.match((await request(resPath(women))).data,/Organiser-verified results/);
  // Revoke only this fictional actor's session; stale cookies must fail closed.
  await query("UPDATE wpu_auth_sessions SET revoked_at=datetime('now') WHERE account_id IN (SELECT account_id FROM wpu_auth_emails WHERE email_normalized=?)","singles-young@solo.wpu.test");
  await request("/api/passport/updates",{cookie:young.cookie,status:401});
  if(inboxPilot){
    await inbox(young.cookie,401);
    console.log("Actual native player inbox HTTP acceptance passed: committed notices, private receipts, second session, verified correction, revoked session.");
  }
  console.log("Actual private player updates HTTP acceptance passed: signed-in ownership, doubles partner, scheduled publication fence, published results, revoked session.");
  console.log("Saved singles HTTP acceptance passed: Passport entry, shared courts, round robin, pools, knockout, corrections and republished results.");
}

