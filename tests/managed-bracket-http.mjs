import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function verifyManagedBracket({request,signIn,query,host,event,division,players=3}){
  const double=division.format==="double-elimination";
  assert.ok(players===3||players===16&&!double);
  const cookie=host.cookie,studio="/api/event-studio",id=event.id,api=studio+"/run";
  await request(studio,{cookie,body:{action:"publish",id,revision:event.revision}});
  const params={event:id,division:division.id};
  const {data:{setup}}=await request(studio+"/entries",{cookie,body:{...params,action:"save-setup",eventRevision:event.revision,
    setupRevision:0,settings:{amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional test.",closesAt:Math.floor(Date.now()/1000)+3600}}});
  await request(studio+"/entries",{cookie,body:{...params,action:"open",setupRevision:setup.revision}});
  for(let i=0;i<players;i++){
    const p=(await signIn(players===3?"bracket-pilot-"+i:"full-bracket-pilot-"+i,"Bracket Player"+i,115+i)).cookie;
    const entry=(action,extra={})=>request("/api/events/entries",{cookie:p,body:{event:event.slug,division:division.id,action,...extra}});
    await entry("birthDate",{birthDate:"1981-01-01"});
    assert.equal((await entry("enter")).data.entry.status,"confirmed");
  }
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?",id);
  const get=async args=>(await request(api+"?"+new URLSearchParams({event:id,...args}),{cookie})).data;
  assert.equal((await get({view:"desk"})).divisions.find(d=>d.id===division.id).format,division.format);
  const args={...params,entrantKind:"singles",format:division.format};
  let {run}=await get(args);
  const act=async(action,fields={})=>{run=(await request(api,{cookie,body:{...args,action,revision:run.revision,...fields}})).data.run;};
  const ids=run.candidates.map(p=>p.id);
  assert.equal(ids.length,players);
  await act("check-in",{ids});
  await act("lock",{seedOrder:ids,confirmed:true});
  if(players===3)assert.equal(run.state.standaloneKnockout.receipt.byeRecipients[0].seed,1);
  else assert.equal(run.state.standaloneKnockout.receipt.byeRecipients.length,0);
  await act("schedule",{stage:"knockout",start:"09:00",minutes:20,courts:["Court 1"]});
  assert.equal((await get({view:"schedule"})).matches.filter(m=>m.division===division.id).length,double?5:players-1);
  let {readiness}=await get({view:"launch"});
  await request(api,{cookie,body:{event:id,action:"save-rehearsal",basis:readiness.basis,steps:["draw","courts","score"]}});
  ({readiness}=await get({view:"launch"}));
  await request(api,{cookie,body:{event:id,action:"confirm-launch",basis:readiness.basis,launchBasis:readiness.launchBasis,confirmed:true}});
  const fixture=run.state.matches.find(match=>match.a>=0&&match.b>=0);
  assert.ok(fixture);
  const referee=(await signIn("bracket-referee","Bracket Referee",118)).cookie;
  const outsider=(await signIn("bracket-outsider","Bracket Outsider",119)).cookie;
  const [reporter]=await query(`SELECT p.public_player_code AS code FROM wpu_player_profiles p
    JOIN wpu_accounts a ON a.person_id=p.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
    WHERE e.email_normalized='bracket-referee@solo.wpu.test'`);
  await act("official-assign",{match:fixture.id,playerCode:reporter.code});
  const officialApi=studio+"/official";
  const {data:{fixtures}}=await request(officialApi,{cookie:referee});
  let assigned=fixtures.find(match=>match.event===id&&match.id===fixture.id);
  assert.ok(assigned?.pointScoring);
  const device=randomUUID();
  const send=async(action,extra={},actor=referee,status=200)=>{
    const {data}=await request(officialApi,{cookie:actor,status,body:{...params,match:fixture.id,action,revision:assigned.revision,
      boardRevision:assigned.rally?.revision,device,receipt:randomUUID(),...extra}});
    if(status===200)assigned=data.match;
  };
  const downstream=()=>run.state.matches.filter(m=>m.id!==fixture.id).map(m=>({id:m.id,a:m.a,b:m.b}));
  const frozen=downstream();
  const OriginalDate=globalThis.Date;
  globalThis.Date=class extends OriginalDate{
    constructor(...values){super(...(values.length?values:[event.draft.date+"T09:01:00+08:00"]));}
  };
  try{
    await send("start-match",{},outsider,404);
    await send("start-match");
    await send("rally-claim");
    await send("rally-edit",{rally:{type:"game",serve:"a",a:0,b:0}});
    for(let point=0;point<11;point++)await send("rally-edit",{rally:{type:"rally",winner:"a"}});
    await send("rally-submit");
    ({run}=await get(args));
    const reported=run.state.matches.find(match=>match.id===fixture.id).officialReport;
    assert.ok(reported);
    assert.deepEqual(downstream(),frozen,"Referee submission alone does not advance the bracket.");
    await act("score",{match:fixture.id,officialReceipt:reported.id});
    assert.notDeepEqual(downstream(),frozen,"Organiser verification advances the bracket.");
  }finally{globalThis.Date=OriginalDate;}
  while(run.state.matches.some(m=>!m.outcome)){
    const match=run.state.matches.find(m=>m.a>=0&&m.b>=0&&!m.outcome);
    assert.ok(match,"a bracket match is ready to score");
    if(double&&match.bracketPhase==="Grand final"){
      await act("score",{match:match.id,outcome:{kind:"score",a:6,b:11}});
      const reset=run.state.matches.find(m=>m.bracketPhase==="Final reset");
      assert.deepEqual([reset.a,reset.b],[match.a,match.b]);
      await request(api,{cookie,status:422,body:{...args,action:"publish",revision:run.revision,confirmed:true}});
      await act("score",{match:reset.id,outcome:{kind:"score",a:11,b:9}});
      await request(api,{cookie,status:409,body:{...args,action:"score",revision:run.revision,match:match.id,
        outcome:{kind:"score",a:11,b:6},reason:"This would remove the completed reset."}});

    }else{
      await act("score",{match:match.id,outcome:{kind:"score",a:11,b:6}});
    }
  }
  await act("publish",{confirmed:true});
  const results=(await request("/events/"+event.slug+"/results/"+division.id)).data;
  assert.match(results,/Organiser-verified results/);
  if(double)assert.match(results,/Final reset/);
  if(players===16){
    const exported=await get({...args,view:"export",file:"json"});
    assert.equal(exported.verifiedResults.matches.length,15);
    assert.ok(exported.verifiedResults.matches.every(m=>m.outcome));
    assert.match(results,/Official WPU ranking points are not calculated/);
  }
  const {closeout}=await get({view:"event-closeout"});
  assert.equal(closeout.status,"ready");
  assert.equal((await request(api,{cookie,body:{event:id,action:"sign-event-closeout",confirmed:true,basis:closeout.basis}})).data.closeout.status,"closed");
  if(double){
    const reset=run.state.matches.find(m=>m.bracketPhase==="Final reset");
    await act("score",{match:reset.id,outcome:{kind:"score",a:9,b:11},reason:"Correct the reset score."});
    assert.equal((await get({view:"event-closeout"})).closeout.status,"needs-review");
    const stale=await get({...args,view:"export",file:"json"});
    assert.deepEqual(stale.verifiedResults.matches.at(-1).outcome,{kind:"score",a:11,b:9});
    await act("publish",{confirmed:true});
    const corrected=await get({...args,view:"export",file:"json"});
    assert.equal(corrected.verifiedResults.format,"double-elimination");
    assert.deepEqual(corrected.verifiedResults.matches.at(-1).outcome,{kind:"score",a:9,b:11});
    assert.equal(corrected.corrections[0].reason,"Correct the reset score.");
    assert.match(await get({...args,view:"export",file:"csv"}),/Final reset/);
    const ready=(await get({view:"event-closeout"})).closeout;
    const signed=(await request(api,{cookie,body:{event:id,action:"sign-event-closeout",confirmed:true,basis:ready.basis}})).data.closeout;
    assert.equal(signed.status,"closed");
    assert.ok(signed.receipt.edition>1);
  }
  console.log("Managed "+players+"-player "+division.format+": WPU entries, confirmed draw, referee point scoring, verified advancement and signed receipt passed.");
}
