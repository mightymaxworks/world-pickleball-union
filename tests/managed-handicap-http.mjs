import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function verifyManagedHandicap({request,signIn,query,host,event,division}){
  const cookie=host.cookie,eventId=event.id,studio="/api/event-studio",api=studio+"/run";
  const args={event:eventId,division:division.id};
  await request(studio,{cookie,body:{action:"publish",id:eventId,revision:event.revision}});
  const {data:{setup}}=await request(studio+"/entries",{cookie,body:{...args,action:"save-setup",eventRevision:event.revision,
    setupRevision:0,settings:{amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional test.",closesAt:Math.floor(Date.now()/1000)+3600}}});
  await request(studio+"/entries",{cookie,body:{...args,action:"open",setupRevision:setup.revision}});
  const players=[];
  for(const [i,gender] of ["male","male","female","female","male","female"].entries()){
    const alias="handicap-"+i;
    players.push((await signIn(alias,"Starting Score Player"+i,130+i)).cookie);
    await query(`UPDATE wpu_persons SET birth_date='1981-01-01',gender=?
      WHERE id=(SELECT person_id FROM wpu_accounts JOIN wpu_auth_emails ON account_id=wpu_accounts.id WHERE email_normalized=?)`,gender,alias+"@solo.wpu.test");
  }
  const entry=(i,action,extra={})=>request("/api/events/entries",{cookie:players[i],body:{event:event.slug,division:division.id,action,...extra}});
  for(let i=0;i<players.length;i+=2){
    const invite=(await entry(i,"enter")).data.entry.invite;
    assert.equal((await entry(i+1,"accept",{invite})).data.entry.status,"confirmed");
  }
  await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?",eventId);
  const get=async extra=>(await request(api+"?"+new URLSearchParams({event:eventId,...extra}),{cookie})).data;
  let {run}=await get(args);
  const act=async (action,fields={},status=200)=>{
    const {data}=await request(api,{cookie,status,body:{...args,revision:run.revision,action,...fields}});
    if(status===200)run=data.run;
  };
  await act("check-in",{ids:run.candidates.map(c=>c.id)});
  await act("lock");
  await act("schedule",{start:"09:00",minutes:20,courts:["Court 1"]});
  let {readiness}=await get({view:"launch"});
  await request(api,{cookie,body:{event:eventId,action:"save-rehearsal",basis:readiness.basis,steps:["draw","courts","score"]}});
  ({readiness}=await get({view:"launch"}));
  await request(api,{cookie,body:{event:eventId,action:"confirm-launch",basis:readiness.basis,launchBasis:readiness.launchBasis,confirmed:true}});
  const match=run.state.matches.find(m=>m.gameRules.start.includes(3)), boosted=match.gameRules.start[0]===3?"a":"b";
  assert.equal(match.gameRules.target,15);
  assert.equal(run.state.pairs[match[boosted]].pairKind,"women");
  const referee=(await signIn("handicap-referee","Starting Score Official",137)).cookie;
  const [reporter]=await query(`SELECT p.public_player_code AS code FROM wpu_player_profiles p
    JOIN wpu_accounts a ON a.person_id=p.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
    WHERE e.email_normalized='handicap-referee@solo.wpu.test'`);
  await act("official-assign",{match:match.id,playerCode:reporter.code});
  const official=studio+"/official";
  let assignment=(await request(official,{cookie:referee})).data.fixtures.find(m=>m.event===eventId);
  assert.deepEqual(assignment.gameRules,match.gameRules);
  const device=randomUUID();
  const send=async (action,fields={})=>{
    const {data}=await request(official,{cookie:referee,body:{...args,action,match:match.id,revision:assignment.revision,
      boardRevision:assignment.rally?.revision,device,receipt:randomUUID(),...fields}});
    assignment=data.match;
  };
  const Clock=globalThis.Date;
  globalThis.Date=class extends Clock{
    constructor(...args){super(...(args.length?args:[event.draft.date+"T"+match.time+":30+08:00"]));}
  };
  try{
    await send("start-match");
    await send("rally-claim");
    await send("rally-edit",{rally:{type:"game",serve:boosted,a:0,b:0}});
    assert.deepEqual(assignment.rally.board.score,match.gameRules.start);
    const board=(await request("/events/"+event.slug+"?view=courts")).data.replaceAll("<!-- -->","");
    assert.ok(board.includes("Live score "+match.gameRules.start.join("–")));
    assert.equal(assignment.rally.board.server.position,"right");
    await send("rally-edit",{rally:{type:"rally",winner:boosted}});
    assert.equal(assignment.rally.board.server.position,"left");
    for(let i=1;i<12;i++)await send("rally-edit",{rally:{type:"rally",winner:boosted}});
    await send("rally-submit");
    ({run}=await get(args));
    const {officialReport}=run.state.matches.find(m=>m.id===match.id);
    await act("score",{match:match.id,officialReceipt:officialReport.id});
  }finally{globalThis.Date=Clock;}
  const rest=run.state.matches.filter(m=>!m.outcome);
  await act("score",{match:rest[0].id,outcome:{kind:"score",a:11,b:5}},422);
  for(const pending of rest)await act("score",{match:pending.id,outcome:{kind:"score",a:15,b:5}});
  await act("publish",{confirmed:true});
  const result=(await request("/events/"+event.slug+"/results/"+division.id)).data;
  assert.match(result,/Organiser-verified results/);
  assert.match(result.replaceAll("<!-- -->",""),/Side-out to 15 · win by 2/);
  assert.match(await get({...args,view:"export",file:"csv"}),/Side A starting score,Side B starting score,Game target/);
  const {closeout}=await get({view:"event-closeout"});
  assert.equal(closeout.status,"ready");
  assert.equal((await request(api,{cookie,body:{event:eventId,action:"sign-event-closeout",basis:closeout.basis,confirmed:true}})).data.closeout.status,"closed");
  console.log("Managed handicaps: Passport pairs, frozen game rules, referee start at 3–0, target 15, verified results and sign-off passed.");
}
