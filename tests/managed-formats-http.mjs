import assert from "node:assert/strict";

export async function verifyManagedFormats({request,signIn,query,host,event,singles,doubles}){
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
  const players=await Promise.all(Array.from({length:8},(_,i)=>signIn("mixed-pilot-"+i,"Mixed Player"+i,100+i)));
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
  await s.act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]});
  await d.act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]},422);
  await d.act("schedule",{start:"09:00",minutes:20,courts:["Court 2"]},422);
  await d.act("schedule",{start:"12:00",minutes:20,courts:["Court 1"]});
  const {readiness}=await get({view:"launch"});
  await request(runApi,{cookie,body:{event:event.id,action:"save-rehearsal",basis:readiness.basis,steps:["draw","courts","score"]}});
  const saved=(await get({view:"launch"})).readiness;
  await request(runApi,{cookie,body:{event:event.id,action:"confirm-launch",basis:saved.basis,launchBasis:saved.launchBasis,confirmed:true}});
  const score=async x=>{
    for(;;){
      const match=x.run.state.matches.find(m=>!m.outcome&&m.a>=0&&m.b>=0);
      if(!match)return;
      await x.act("score",{match:match.id,outcome:{kind:"score",a:11,b:4}});
    }
  };
  await score(s);
  await s.act("publish",{confirmed:true});
  assert.equal((await guide(singles)).anotherDivisionBlocked,true);
  await score(d);
  assert.equal((await guide(doubles)).awaitingKnockout,true);
  await d.act("lock-knockout",{confirmed:true});
  await d.act("schedule",{stage:"knockout",start:"15:00",minutes:20,courts:["Court 1"]});
  await score(d);
  await d.act("publish",{confirmed:true});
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
