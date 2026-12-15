import assert from "node:assert/strict";

export async function verifyManagedRanked({request,signIn,query,host,event,division}){
  const cookie=host.cookie,eventId=event.id,studio="/api/event-studio",api=studio+"/run";
  const args={event:eventId,division:division.id};
  await request(studio,{cookie,body:{action:"publish",id:eventId,revision:event.revision}});
  const players=[];
  for(let i=0;i<8;i++){
    const alias="cutoff-player-"+i;
    const {cookie}=await signIn(alias,"Cutoff Player"+i,140+i);
    await query(`UPDATE wpu_persons SET birth_date='1980-01-01',gender='male' WHERE id=(
      SELECT person_id FROM wpu_accounts JOIN wpu_auth_emails ON account_id=wpu_accounts.id WHERE email_normalized=?)`,alias+"@solo.wpu.test");
    const [p]=await query(`SELECT p.public_player_code AS code FROM wpu_player_profiles p JOIN wpu_accounts a ON a.person_id=p.person_id
      JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?`,alias+"@solo.wpu.test");
    players.push({cookie,code:p.code});
  }
  const setupFields={amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional test.",closesAt:Math.floor(Date.now()/1000)+3600};
  const save=(setupRevision,settings,status=200)=>request(studio+"/entries",{cookie,status,body:{...args,action:"save-setup",eventRevision:event.revision,setupRevision,settings}});
  const open=(setupRevision,status=200)=>request(studio+"/entries",{cookie,status,body:{...args,action:"open",setupRevision}});
  let {data:{setup}}=await save(0,setupFields);
  assert.match((await open(setup.revision,422)).data.error,/Save a test ranking snapshot/);
  const testCutoff={track:division.entry.track,date:division.entry.cutoffDate,
    entries:players.slice(0,7).map(({code},i)=>({code,points:i<6?division.entry.minimum:division.entry.minimum-1}))};
  await save(setup.revision,{...setupFields,testCutoff:{...testCutoff,date:"2000-01-01"}},422);
  ({data:{setup}}=await save(setup.revision,{...setupFields,testCutoff}));
  await open(setup.revision);
  await save(setup.revision,{...setupFields,testCutoff},409);
  const entry=(i,action,extra={},status=200)=>request("/api/events/entries",{cookie:players[i].cookie,status,body:{event:event.slug,division:division.id,action,...extra}});
  await entry(6,"enter",{},422);
  await entry(7,"enter",{},422);
  for(let i=0;i<6;i+=2){
    const invite=(await entry(i,"enter")).data.entry.invite;
    if(i===0)await entry(6,"accept",{invite},422);
    assert.equal((await entry(i+1,"accept",{invite})).data.entry.status,"confirmed");
  }
  assert.doesNotMatch((await request("/events/"+event.slug+"/enter/"+division.id,{cookie:players[0].cookie})).data,/WPU-[A-F0-9]{32}/);
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?",eventId);
  const get=async q=>(await request(api+"?"+new URLSearchParams({event:eventId,...q}),{cookie})).data;
  let {run}=await get(args);
  const act=async (action,fields={})=>{
    const {data}=await request(api,{cookie,body:{...args,revision:run.revision,action,...fields}});
    run=data.run;
  };
  assert.equal(run.candidates.length,3);
  await act("check-in",{ids:run.candidates.map(c=>c.id)});
  await act("lock");
  await act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]});
  let {readiness}=await get({view:"launch"});
  await request(api,{cookie,body:{event:eventId,action:"save-rehearsal",basis:readiness.basis,steps:["draw","courts","score"]}});
  ({readiness}=await get({view:"launch"}));
  await request(api,{cookie,body:{event:eventId,action:"confirm-launch",basis:readiness.basis,launchBasis:readiness.launchBasis,confirmed:true}});
  for(const match of run.state.matches)await act("score",{match:match.id,outcome:{kind:"score",a:11,b:7}});
  await act("publish",{confirmed:true});
  const {closeout}=await get({view:"event-closeout"});
  assert.equal(closeout.status,"ready");
  assert.equal((await request(api,{cookie,body:{event:eventId,action:"sign-event-closeout",basis:closeout.basis,confirmed:true}})).data.closeout.status,"closed");
  const {passport}= (await request("/api/passport",{cookie:players[0].cookie})).data;
  assert.deepEqual(passport.sportingRecord,{records:[],seasons:[]});
  console.log("Managed ranking cutoff: missing and frozen snapshot, both partners’ eligibility, verified results and isolated sign-off passed.");
}
