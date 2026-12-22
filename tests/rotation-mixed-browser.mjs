import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {chromium} from "playwright";
import {newDivision} from "../src/lib/events/competition.ts";

// Run only after the private rotation acceptance on the SAME isolated DB has
// passed, then apply the two additive mixed migrations. All data is fictional.
export async function verifyMixedRotation({base,request,query,organiser,organisation,signIn}){
 const studio="/api/event-studio",entries=studio+"/entries",runApi=studio+"/run";
 const env=globalThis[Symbol.for("__cloudflare-context__")].env,previous=env.WPU_EXTERNAL_ROSTER_EVENT_ID;
 const legacyRows=await query("SELECT id,revision,published_revision,draft_json,published_json FROM wpu_studio_events ORDER BY id");
 const pilotOrg="organiser-pilot:"+randomUUID();
 await query("INSERT INTO wpu_organisations(id,name,status) VALUES(?,?,'verified')",pilotOrg,"Fictional Mixed Club");
 await query("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) SELECT ?,account_id,'organiser','organisation',? FROM wpu_role_assignments WHERE scope_id=? AND role='organiser' AND revoked_at IS NULL LIMIT 1",randomUUID(),pilotOrg,organisation);
 const seed=name=>{const d=newDivision("rotational-doubles",randomUUID(),[]);return {...d,name,capacity:4,rotation:{...d.rotation,rounds:1,courts:1}};};
 const a=seed("Fictional rotation A"),b=seed("Fictional rotation B"),ordinary={...newDivision("doubles",randomUUID(),[a,b]),name:"Fictional fixed doubles",format:"round-robin",capacity:3};
 const date="2030-05-25",title="Fictional Mixed Rotation Acceptance";
 const post=(path,body,status=200)=>request(path,{cookie:organiser,body,status});
 const {data:{event}}=await post(studio,{action:"create",organisation:pilotOrg,draft:{title,date,venue:"Fictional venue",timezone:"UTC",description:"",activities:[],divisions:[a,b,ordinary]}},201);
 const url="/events/"+event.slug,path=d=>url+"/results/"+d.id;
 const target=d=>({event:event.id,division:d.id,eventRevision:event.revision});
 const view=(d,v)=>entries+"?"+new URLSearchParams({event:event.id,division:d.id,revision:String(event.revision),view:v});
 const score=(d,runRevision,allocationRevision,x,y,action="score")=>({...target(d),action:"rotation-score",runRevision,allocationRevision,command:{action,fixture:"R1-M1",outcome:{kind:"score",a:x,b:y},...(action==="correct"?{reason:"Fictional scorecard correction"}:{})}});
 const read=d=>request(view(d,"rotation-publication"),{cookie:organiser});
 try{
  // Opt ONLY this isolated event into the existing ordinary import pilot.
  env.WPU_EXTERNAL_ROSTER_EVENT_ID=event.id;
  const header="first_name,last_name,gender,date_of_birth,player_id,team_id\n";
  const csv=(prefix,n,pairs)=>header+Array.from({length:n},(_,i)=>`Fictional,${prefix}${i+1},,,${prefix}${i+1},${pairs?prefix+"-pair-"+Math.floor(i/2):""}`).join("\n");
  for(const [d,roster] of [[a,csv("Alpha",4,false)],[b,csv("Bravo",4,false)],[ordinary,csv("Fixed",6,true)]]){
   const {data:preview}=await post(entries,{...target(d),action:"preview-external",csv:roster});
   await post(entries,{...target(d),action:"import-external",csv:roster,receipt:preview.receipt});
  }
  const courts=[{id:"venue-1",name:"Venue 1"}];
  await post(studio+"/schedule",{event:event.id,revision:0,eventRevision:event.revision,book:{plans:[{id:"base",name:"Fictional plan",days:[date],courts,windows:[{date,court:"venue-1",start:540,end:1020}],bookings:[],rules:[],placements:[],timing:{minutes:20,rest:0}}]}});
  await request(url,{status:404});
  for(const d of [a,b]){
   const {data:round}=await request(view(d,"rotation-preview"),{cookie:organiser});
   await post(entries,{...target(d),action:"confirm-rotation",planRevision:round.plan.revision,receipt:round.plan.receipt});
  }
  const {data:privateCourt}=await request(view(a,"rotation-courts"),{cookie:organiser});
  await post(entries,{...target(a),action:"confirm-rotation-courts",courtIds:privateCourt.courtIds,planRevision:privateCourt.confirmation.revision,receipt:privateCourt.confirmation.receipt});
  const {data:privateSaved}=await request(view(a,"rotation-courts"),{cookie:organiser});
  // Mixed programme publication is explicit; no roster names or final results
  // are exposed yet. Ordinary registration attaches, rotation never does.
  await post(studio,{action:"publish",id:event.id,revision:event.revision});
  await post(entries,{...target(a),action:"activate-rotation-courts",courtIds:privateSaved.courtIds,planRevision:privateSaved.confirmation.revision,receipt:privateSaved.confirmation.receipt},409);
  const publicEvent=(await request(url)).data;
  assert.match(publicEvent,/Fictional fixed doubles/);assert.match(publicEvent,/no official ranking points/i);assert.doesNotMatch(publicEvent,/Alpha1|Bravo1/);
  await request(path(a),{status:404});await request(path(b),{status:404});
  assert.deepEqual((await query("SELECT division_id FROM wpu_event_registration WHERE event_id=?",event.id)).map(r=>r.division_id),[ordinary.id]);
  // Publish an ordinary result through the existing confirmed completed-result
  // operator flow, not a seeded public_json or a rotation-specific shortcut.
  const ordinaryRoute=runApi+"?"+new URLSearchParams({event:event.id,division:ordinary.id,entrantKind:"doubles"});
  let ordinaryRun=(await request(ordinaryRoute,{cookie:organiser})).data.run;
  assert.equal(ordinaryRun.candidates.length,3);
  async function act(action,more={}){const {data}=await post(runApi,{event:event.id,division:ordinary.id,entrantKind:"doubles",revision:ordinaryRun.revision,action,...more});if(data.run)ordinaryRun=data.run;}
  await act("check-in",{ids:ordinaryRun.candidates.map(p=>p.id)});await act("lock");
  for(const m of ordinaryRun.state.matches)await act("score",{match:m.id,outcome:{kind:"score",a:11,b:7},completedResult:true,confirmCompletedResult:true});
  await act("publish",{confirmed:true});assert.match((await request(path(ordinary))).data,/Organiser-verified results/);
  const protectedState=async()=>({event:await query("SELECT revision,published_revision,draft_json,published_json FROM wpu_studio_events WHERE id=?",event.id),ordinary:await query("SELECT * FROM wpu_tournament_runs WHERE event_id=? AND division_id=?",event.id,ordinary.id),registrations:await query("SELECT * FROM wpu_event_registration WHERE event_id=?",event.id)});
  const baseline=await protectedState();
  for(const d of [a,b]){
   const {data:plan}=await request(view(d,"rotation-courts"),{cookie:organiser});
   await post(entries,{...target(d),action:"confirm-rotation-courts",courtIds:plan.courtIds,planRevision:plan.confirmation.revision,receipt:plan.confirmation.receipt});
   const {data:saved}=await request(view(d,"rotation-courts"),{cookie:organiser});
   await post(entries,{...target(d),action:"activate-rotation-courts",courtIds:saved.courtIds,planRevision:saved.confirmation.revision,receipt:saved.confirmation.receipt});
  }
  const leases=(await query("SELECT booking_json FROM wpu_rotation_active_allocations WHERE event_id=? ORDER BY division_id",event.id)).flatMap(r=>JSON.parse(r.booking_json));
  assert.equal(leases.length,2);assert.notEqual(leases[0].start,leases[1].start,"The shared single court must not overlap.");
  const outsider=(await signIn("mixed-rotation-outsider","Fictional outsider",96)).cookie;
  await request(view(a,"rotation-publication"),{cookie:outsider,status:404});
  assert.equal((await read(a)).data.status,"invalid");
  for(const d of [a,b])await post(entries,score(d,1,1,11,7));
  const reviewA=(await read(a)).data,reviewB=(await read(b)).data;
  assert.equal(reviewA.status,"review");assert.equal(reviewB.status,"review");assert.notEqual(reviewA.receipt,reviewB.receipt);
  const publish=(d,receipt)=>({...target(d),action:"publish-rotation-results",receipt});
  await post(entries,publish(b,reviewA.receipt),409);
  await request(entries,{cookie:outsider,status:404,body:publish(a,reviewA.receipt)});
  await post(entries,publish(a,reviewA.receipt));await post(entries,publish(b,reviewB.receipt));
  assert.match((await request(path(a))).data,/11–7/);assert.match((await request(path(b))).data,/11–7/);
  const eventPage=(await request(url)).data;assert.ok(eventPage.includes(path(a))&&eventPage.includes(path(b))&&eventPage.includes(path(ordinary)));
  const beforeOther=await query("SELECT * FROM wpu_rotation_division_result_editions WHERE event_id=? AND division_id=?",event.id,b.id);
  await post(entries,score(a,2,2,7,11,"correct"),422);
  const current=(await read(a)).data;assert.equal(current.status,"published");
  await post(entries,{...target(a),action:"withdraw-rotation-results",receipt:current.receipt});
  await request(path(a),{status:404});await request(path(b));await request(path(ordinary));await request(url);
  await post(entries,score(a,2,2,7,11,"correct"));
  await post(entries,publish(a,reviewA.receipt),409);
  await post(entries,publish(a,(await read(a)).data.receipt));
  assert.match((await request(path(a))).data,/7–11/);
  assert.deepEqual(await protectedState(),baseline);assert.deepEqual(await query("SELECT * FROM wpu_rotation_division_result_editions WHERE event_id=? AND division_id=?",event.id,b.id),beforeOther);
  const legacyAfter=await query("SELECT id,revision,published_revision,draft_json,published_json FROM wpu_studio_events WHERE id<>? ORDER BY id",event.id);assert.deepEqual(legacyAfter,legacyRows);
  const sportingSnapshot=async()=>({
   ordinary:await protectedState(),
   rotations:await query("SELECT * FROM wpu_rotation_drafts WHERE event_id=? ORDER BY division_id",event.id),
   leases:await query("SELECT * FROM wpu_rotation_active_allocations WHERE event_id=? ORDER BY division_id",event.id),
   editions:await query("SELECT * FROM wpu_rotation_division_result_editions WHERE event_id=? ORDER BY division_id,edition",event.id),
  });
  const beforeBrowser=await sportingSnapshot();
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
   for(const width of [390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:850}}),page=await ctx.newPage();
    await page.goto(base+path(a));await page.getByRole("heading",{name:a.name,exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    await page.goto(base+path(ordinary));await page.getByRole("heading",{name:ordinary.name,exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    // Signed-in WPU journey: direct live link retains a rotation division, the
    // first-party locale selector changes presentation only, peer division
    // switching survives reload, and no sporting request is written.
    await ctx.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
    const writes=[];page.on("request",r=>{if(r.method()!=="GET"&&r.method()!=="HEAD"&&new URL(r.url()).pathname.startsWith("/api/event-studio"))writes.push(r.method()+" "+r.url());});
    const deep=base+"/event-studio?"+new URLSearchParams({event:event.id,step:"live",view:"results",division:a.id});
    await page.goto(deep);
    await page.locator('.es-connected[data-mode="live"][data-workspace-view="results"]').waitFor();
    await page.locator('[data-selected-division="'+a.id+'"]').waitFor();
    await page.getByRole("region",{name:"Rotation scoring desk",exact:true}).getByText("7–11",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Review publication",exact:true}).click();
    await page.getByText("Verified results are public.",{exact:true}).waitFor();
    await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
    await page.getByRole("region",{name:"轮转双打记分台",exact:true}).getByText("7–11",{exact:true}).waitFor();
    await page.getByRole("region",{name:"轮转双打最终赛果",exact:true}).waitFor();
    await page.getByRole("region",{name:"切换组别",exact:true}).waitFor();
    await page.locator('[data-selected-division="'+a.id+'"]').waitFor();
    await page.locator('[data-division-id="'+b.id+'"]').click();
    await page.locator('[data-selected-division="'+b.id+'"]').waitFor();
    await page.getByRole("region",{name:"轮转双打记分台",exact:true}).getByText("11–7",{exact:true}).waitFor();
    await page.waitForURL(u=>u.searchParams.get("division")===b.id);
    await page.reload();
    await page.getByLabel("语言偏好（预览）",{exact:true}).waitFor();
    await page.locator('[data-selected-division="'+b.id+'"]').waitFor();
    await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
    await page.getByRole("region",{name:"Switch division",exact:true}).waitFor();
    await page.locator('[data-division-id="'+ordinary.id+'"]').click();
    await page.locator('[data-selected-division="'+ordinary.id+'"]').waitFor();
    await page.locator('[data-division-id="'+b.id+'"]').click();
    await page.getByRole("region",{name:"Rotation scoring desk",exact:true}).getByText("11–7",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    assert.deepEqual(writes,[],"Locale and division navigation must never write sporting state");
    await ctx.close();
   }
  }finally{await browser.close();}
  assert.deepEqual(await sportingSnapshot(),beforeBrowser,"Signed-in language and division navigation is read-only.");
  console.log("Mixed rotation: current programme + ordinary published result + two shared-court rotation divisions, independent verified withdrawal/correction, scoped access and phone/desktop results passed.");
 }finally{if(previous===undefined)delete env.WPU_EXTERNAL_ROSTER_EVENT_ID;else env.WPU_EXTERNAL_ROSTER_EVENT_ID=previous;}
}
