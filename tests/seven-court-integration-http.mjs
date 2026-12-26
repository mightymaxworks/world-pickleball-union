import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {matchReference} from "../src/lib/tournaments/match-reference.ts";
import {projectDisplayV1} from "../packages/waypoint-public-sdk/index.mjs";

// A separate opt-in native D1 fixture. This function is only called by the
// disposable loopback launcher; never seed the live WPU database.
export async function verifySevenCourtIntegration({request,signIn,query,host,event,divisions,base}){
 assert.equal(process.env.WPU_QA_NATIVE_D1,"1");
 assert.equal(process.env.WPU_QA_EVENT_CALLS,"1");
 assert.equal(process.env.WPU_QA_EVENT_MEDIA,"1");
 assert.match(event.draft.title,/Fictional seven-court/);
 const cookie=host.cookie,id=event.id,slug=event.slug,date=event.draft.date,studio="/api/event-studio",api=studio+"/run";
 const eventPage="/events/"+slug,officialApi=studio+"/official",callApi=studio+"/call-pilot",mediaApi=studio+"/media-coverage";
 const read=(path,actor=cookie)=>request(path,{cookie:actor}).then(r=>r.data);
 const get=(args)=>read(api+"?"+new URLSearchParams({event:id,...args}));
 const command=(action,fields={},status=200)=>request(api,{cookie,status,body:{event:id,action,...fields}});
 const entries=new Map();
 await request(studio,{cookie,body:{action:"publish",id,revision:event.revision}});
 for(const [index,division] of divisions.entries()){
  const args={event:id,division:division.id};
  const {data:{setup}}=await request(studio+"/entries",{cookie,body:{...args,action:"save-setup",eventRevision:event.revision,setupRevision:0,
   settings:{amount:0,currency:"SGD",contact:"test@solo.wpu.test",terms:"Fictional seven-court fixture.",closesAt:Math.floor(Date.now()/1000)+3600}}});
  await request(studio+"/entries",{cookie,body:{...args,action:"open",setupRevision:setup.revision}});
  for(let n=0;n<8;n++){
   const {cookie:player}=await signIn("seven-court-player-"+index+"-"+n,"Seven Court Player "+index+"-"+n,200+2*n+index);
   const enter=(action,extra={})=>request("/api/events/entries",{cookie:player,body:{event:slug,division:division.id,action,...extra}});
   await enter("birthDate",{birthDate:"1981-01-01"});
   const {data:{entry}}=await enter("enter");assert.equal(entry.status,"confirmed");
   entries.set(entry.id,player);
  }
 }
 // This query touches only the newly generated isolated event.
 await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?",id);
 const runArgs=division=>({division:division.id,entrantKind:"singles"});
 const run=async division=>(await get(runArgs(division))).run;
 const act=async(division,action,fields={})=>command(action,{...runArgs(division),revision:(await run(division)).revision,...fields});
 for(const division of divisions){
  const initial=await run(division);assert.equal(initial.candidates.length,8);
  await act(division,"check-in",{ids:initial.candidates.map(c=>c.id)});
  await act(division,"lock",{poolCount:4});
  assert.equal((await run(division)).state.matches.length,4);
 }
 const scheduleApi=studio+"/schedule";
 const before=await read(scheduleApi+"?view=publication&event="+id);
 const courts=Array.from({length:7},(_,i)=>({id:"court-"+(i+1),name:"Court "+(i+1)}));
 const plan={id:"seven-court",name:"Fictional seven-court venue",days:[date],courts,windows:courts.map(c=>({date,court:c.id,start:540,end:1020})),bookings:[],rules:[],placements:[],timing:{minutes:20,rest:15}};
 await request(scheduleApi,{cookie,body:{event:id,eventRevision:event.revision,revision:before.revision,privateFixtures:true,book:{plans:[plan]}}});
 const {data:batch}=await command("suggest-court-plan",{date});
 assert.equal(batch.moves.length,8);
 assert.equal(new Set(batch.moves.map(m=>m.courtId)).size,7);
 assert.equal((await request(eventPage+"/display/feed?lang=en")).data.matches.length,0);
 await command("event-court-plan",{moves:batch.moves,basis:batch.basis,confirmed:true,receipt:batch.preview.receipt});
 const publish=await read(scheduleApi+"?view=publication&event="+id);
 await request(scheduleApi,{cookie,body:{event:id,action:"publish-fixtures",revision:publish.revision,eventRevision:publish.eventRevision,publishedRevision:publish.publishedRevision,basis:publish.basis,confirmed:true}});
 const fixtures=[];
 for(const division of divisions){
  const {state}=await run(division);
  for(const m of state.matches)fixtures.push({division,match:m.id,code:matchReference(slug,division.id,m.id),court:m.court,time:m.time,players:[state.pairs[m.a].id,state.pairs[m.b].id].map(k=>entries.get(k))});
 }
 const opening=fixtures.filter(m=>m.time==="09:00");
 assert.equal(opening.length,7,"Seven real fixtures must share the opening slot.");
 assert.equal(new Set(opening.map(m=>m.court)).size,7);
 assert.equal(new Set(opening.map(m=>m.division.id)).size,2);
 assert.equal(new Set(opening.flatMap(m=>m.players)).size,14);
 for(const [i,m] of opening.entries()){
  const ref=await signIn("seven-court-official-"+i,"Seven Court Official "+i,220+i);
  m.ref=ref.cookie;m.device=randomUUID();
  const {passport}=await read("/api/passport",m.ref);
  await act(m.division,"official-assign",{match:m.match,playerCode:passport.playerCode});
 }
 let {readiness}=await get({view:"launch"});
 await command("save-rehearsal",{basis:readiness.basis,steps:["draw","courts","score"]});
 ({readiness}=await get({view:"launch"}));
 await command("confirm-launch",{basis:readiness.basis,launchBasis:readiness.launchBasis,confirmed:true});
 for(const [i,court] of courts.entries()){
  const desk=await read(mediaApi+"?event="+id);
  const camera=desk.courts.find(c=>c.id===court.id);assert.ok(camera);
  await request(mediaApi,{cookie,body:{event:id,court:court.id,revision:camera.revision,scheduleRevision:desk.scheduleRevision,url:"https://youtu.be/"+("Z".repeat(10))+i,published:true,rightsConfirmed:true}});
 }
 const RealDate=globalThis.Date;
 globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[date+"T09:00:00+08:00"]));}};
 const assignment=async m=>{
  const {fixtures}=await read(officialApi,m.ref);
  const own=fixtures.filter(f=>f.event===id);
  assert.equal(own.length,1,"Every official has one authorised fixture.");
  return own.find(f=>f.id===m.match);
 };
 const send=async(m,action,extra={},actor=m.ref,status=200)=>{
  const a=await assignment(m);assert.ok(a);
  return request(officialApi,{cookie:actor,status,body:{event:id,division:m.division.id,match:m.match,action,revision:a.revision,boardRevision:a.rally?.revision,device:m.device,receipt:randomUUID(),...extra}});
 };
 const display=lang=>request(eventPage+"/display/feed?lang="+lang).then(r=>r.data);
 try{
  const {ready}=await read(callApi+"?event="+id);
  assert.deepEqual(new Set(ready.map(c=>c.code)),new Set(opening.map(m=>m.code)));
  for(const m of opening)assert.equal((await request(callApi,{cookie,body:{event:id,code:m.code}})).data.issued,true);
  const called=await display("zh-Hans");
  assert.equal(called.calls.length,7);
  for(const m of opening){
   const call=called.calls.find(c=>c.code===m.code);assert.ok(call);
   for(const player of m.players){
    const {calls}=await read("/api/passport/calls",player);
    assert.deepEqual(calls.map(c=>c.id),[call.id]);
    await request("/api/passport/calls",{cookie:player,body:{id:call.id}});
   }
  }
  // A real official cannot score another live match.
  await send(opening[0],"start-match",{},opening[1].ref,404);
  for(const m of opening){
   await send(m,"start-match");await send(m,"rally-claim");
   await send(m,"rally-edit",{rally:{type:"game",serve:"a",a:0,b:0}});
  }
  // Simultaneous HTTP writes across independent division revisions, not
  // merely seven matches having the playing status at the same time.
  const one=opening[0],two=opening.find(m=>m.division.id!==one.division.id);
  assert.ok(two);
  const point={type:"rally",winner:"a"},receipt=randomUUID(),stale=(await assignment(one)).rally.revision;
  await Promise.all([send(one,"rally-edit",{receipt,rally:point,boardRevision:stale}),send(two,"rally-edit",{rally:point})]);
  await send(one,"rally-edit",{receipt,rally:point,boardRevision:stale});
  await send(one,"rally-edit",{receipt,rally:{type:"rally",winner:"b"}},one.ref,409);
  await send(one,"rally-edit",{rally:point,boardRevision:stale},one.ref,409);
  assert.deepEqual((await assignment(one)).rally.board.score,[1,0]);
  assert.deepEqual((await assignment(two)).rally.board.score,[1,0]);
  // Correction must remove the score from the same public match, not
  // create a second fixture or a phantom point.
  await send(one,"rally-edit",{rally:{type:"undo"}});
  assert.deepEqual((await assignment(one)).rally.board.score,[0,0]);
  assert.deepEqual((await display("en")).matches.find(m=>m.code===one.code)?.score,[0,0]);
  await send(one,"rally-edit",{rally:point});
  for(const m of opening.filter(m=>m!==one&&m!==two))await send(m,"rally-edit",{rally:point});
  for(const lang of ["en","zh-Hans"]){
   const feed=await display(lang),sdk=projectDisplayV1(feed,{slug,locale:lang});
   assert.equal(feed.calls.length,0);
   const coverage=(await request(eventPage+"/watch/feed?lang="+lang)).data;
   for(const m of opening){
    const match=sdk.matches.find(f=>f.code===m.code);assert.ok(match);
    assert.equal(match.status,"playing");assert.deepEqual(match.score,[1,0]);
    assert.equal(match.court,m.court);
    const camera=coverage.courts.find(c=>c.court===m.court);
    assert.deepEqual(camera?.matches.find(x=>x.code===m.code)?.score,[1,0]);
   }
   assert.equal(sdk.matches.filter(m=>m.status==="playing").length,7);
   assert.doesNotMatch(JSON.stringify(feed),/personalMatchCode|actor_account|receipt|device/);
   assert.doesNotMatch(JSON.stringify(coverage),/personalMatchCode|actor_account|receipt|device/);
  }
  if(base){
   const {chromium}=await import("playwright");
   const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
   try{for(const [width,lang] of [[390,"zh-Hans"],[1440,"en"]]){
    const page=await browser.newPage({viewport:{width,height:900}});
    await page.goto(base+eventPage+"/display?lang="+lang);
    for(const m of opening)await page.locator(".wp-screen-match").filter({hasText:m.code}).locator('[data-score-side="0"]').filter({hasText:/^1$/}).waitFor({timeout:30000});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    // Interrupt the actual native feed on this browser only. The venue
    // board must conceal every stale score, then recover on the same URL.
    const feedPattern="**/display/feed?*";
    await page.route(feedPattern,route=>route.abort("internetdisconnected"));
    const refresh=page.getByRole("button",{name:lang==="zh-Hans"?"立即刷新":"Refresh now",exact:true});
    await refresh.click();
    await page.locator('.wp-screen-status[data-online="false"]').waitFor({timeout:30000});
    assert.equal(await page.locator('.wp-screen-match [data-score-side]').filter({hasText:/^–$/}).count(),14);
    assert.equal(await page.locator(".wp-screen-overlay-link").count(),0);
    await page.unroute(feedPattern);
    await refresh.click();
    await page.locator('.wp-screen-status[data-online="true"]').waitFor({timeout:30000});
    for(const m of opening)await page.locator(".wp-screen-match").filter({hasText:m.code}).locator('[data-score-side="0"]').filter({hasText:/^1$/}).waitFor({timeout:30000});
    await page.close();
    const official=await browser.newPage({viewport:{width,height:900}});
    const token=opening[0].ref,split=token.indexOf("=");
    await official.context().addCookies([{url:"https://localhost",name:token.slice(0,split),value:token.slice(split+1),secure:true,httpOnly:true}]);
    await official.addInitScript(lang=>localStorage.setItem("waypoint.locale.world-pickleball-union",lang),lang);
    const writes=[];official.on("request",r=>{if(r.method()==="POST"&&r.url().includes("/api/event-studio/"))writes.push(r.url());});
    await official.goto(base+"/event-studio/official");
    const next=official.locator(".es-next-official");
    await next.waitFor();
    if(lang==="zh-Hans"){
      await next.getByText(/号场地/).first().waitFor();
      assert.doesNotMatch(await next.innerText(),/\bCourt [1-7]\b|Asia\/Shanghai|Open Court/);
    }else await next.getByText(/Court [1-7]/).first().waitFor();
    assert.ok(await official.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    assert.deepEqual(writes,[]);
    await official.close();
   }}finally{await browser.close();}
  }
  for(const m of opening){
   for(let point=1;point<11;point++)await send(m,"rally-edit",{rally:{type:"rally",winner:"a"}});
   await send(m,"rally-submit");
   const report=(await run(m.division)).state.matches.find(x=>x.id===m.match).officialReport;assert.ok(report);
   await act(m.division,"score",{match:m.match,officialReceipt:report.id});
  }
 }finally{globalThis.Date=RealDate;}
 for(const division of divisions){
  for(const m of (await run(division)).state.matches.filter(m=>!m.outcome))
   await act(division,"score",{match:m.id,outcome:{kind:"score",a:11,b:5}});
  await act(division,"publish",{confirmed:true});
  assert.match((await request(eventPage+"/results/"+division.id)).data,/Organiser-verified results/);
 }
 const {closeout}=await get({view:"event-closeout"});
 assert.equal(closeout.status,"ready");
 assert.equal((await command("sign-event-closeout",{basis:closeout.basis,confirmed:true})).data.closeout.status,"closed");
 const {passport}=await read("/api/passport",opening[0].players[0]);
 assert.deepEqual(passport.sportingRecord,{records:[],seasons:[]},"Fictional matches do not enter official sporting records.");
 assert.ok(!(await request("/events")).data.includes(event.draft.title));
 console.log("Native seven-court integration: two real divisions, 16 accounts, seven independent officials, seven scoped calls, parallel HTTP point scoring, stale/duplicate receipt and correction, bilingual spectator disconnect/recovery, public SDK/camera parity and signed closeout.");
}
