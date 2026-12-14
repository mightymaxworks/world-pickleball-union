import assert from "node:assert/strict";

export async function verifyManagedBracket({request,signIn,query,host,event,division}){
  const cookie=host.cookie,studio="/api/event-studio",id=event.id,api=studio+"/run";
  await request(studio,{cookie,body:{action:"publish",id,revision:event.revision}});
  const params={event:id,division:division.id};
  const {data:{setup}}=await request(studio+"/entries",{cookie,body:{...params,action:"save-setup",eventRevision:event.revision,
    setupRevision:0,settings:{amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional test.",closesAt:Math.floor(Date.now()/1000)+3600}}});
  await request(studio+"/entries",{cookie,body:{...params,action:"open",setupRevision:setup.revision}});
  for(let i=0;i<3;i++){
    const p=(await signIn("bracket-pilot-"+i,"Bracket Player"+i,115+i)).cookie;
    const entry=(action,extra={})=>request("/api/events/entries",{cookie:p,body:{event:event.slug,division:division.id,action,...extra}});
    await entry("birthDate",{birthDate:"1981-01-01"});
    assert.equal((await entry("enter")).data.entry.status,"confirmed");
  }
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?",id);
  const get=async args=>(await request(api+"?"+new URLSearchParams({event:id,...args}),{cookie})).data;
  assert.equal((await get({view:"desk"})).divisions.find(d=>d.id===division.id).format,"single-elimination");
  const args={...params,entrantKind:"singles",format:"single-elimination"};
  let {run}=await get(args);
  const act=async(action,fields={})=>{run=(await request(api,{cookie,body:{...args,action,revision:run.revision,...fields}})).data.run;};
  const ids=run.candidates.map(p=>p.id);
  await act("check-in",{ids});
  await act("lock",{seedOrder:ids,confirmed:true});
  assert.equal(run.state.standaloneKnockout.receipt.byeRecipients[0].seed,1);
  await act("schedule",{stage:"knockout",start:"09:00",minutes:20,courts:["Court 1"]});
  assert.equal((await get({view:"schedule"})).matches.filter(m=>m.division===division.id).length,2);
  let {readiness}=await get({view:"launch"});
  await request(api,{cookie,body:{event:id,action:"save-rehearsal",basis:readiness.basis,steps:["draw","courts","score"]}});
  ({readiness}=await get({view:"launch"}));
  await request(api,{cookie,body:{event:id,action:"confirm-launch",basis:readiness.basis,launchBasis:readiness.launchBasis,confirmed:true}});
  while(run.state.matches.some(m=>!m.outcome)){
    const match=run.state.matches.find(m=>m.a>=0&&m.b>=0&&!m.outcome);
    assert.ok(match,"a bracket match is ready to score");
    await act("score",{match:match.id,outcome:{kind:"score",a:11,b:6}});
  }
  await act("publish",{confirmed:true});
  assert.match((await request("/events/"+event.slug+"/results/"+division.id)).data,/Organiser-verified results/);
  const {closeout}=await get({view:"event-closeout"});
  assert.equal(closeout.status,"ready");
  assert.equal((await request(api,{cookie,body:{event:id,action:"sign-event-closeout",confirmed:true,basis:closeout.basis}})).data.closeout.status,"closed");
  console.log("Managed single elimination: WPU entries, seed and bye, shared court board, verified results and signed receipt passed.");
}
