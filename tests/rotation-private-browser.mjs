import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {chromium} from "playwright";
import {newDivision} from "../src/lib/events/competition.ts";

export async function verifyPrivateRotation({base,request,query,organiser,organisation,signIn}){
 const rotation=newDivision("rotational-doubles",randomUUID(),[]);
 const legacy=newDivision("doubles",randomUUID(),[]);
 const title="Fictional Rotation Acceptance";
 const {data:{event}}=await request("/api/event-studio",{cookie:organiser,status:201,body:{action:"create",organisation,
   draft:{title,date:"2030-05-25",venue:"Synthetic venue",timezone:"UTC",description:"",activities:[],divisions:[rotation,legacy]}}});
 const endpoint="/api/event-studio/entries";
 const workspace=(await request(endpoint+"?event="+event.id,{cookie:organiser})).data;
 assert.ok(workspace.externalDivisions.includes(rotation.id));
 assert.ok(!workspace.externalDivisions.includes(legacy.id),"Private rotation must not enable other formats outside their existing roster gate.");
 assert.ok(!workspace.divisions.some(d=>d.id===rotation.id),"Rotation cannot open ordinary Passport registration.");
 const csv="first_name,last_name,gender,date_of_birth,player_id,team_id\n"+
   Array.from({length:12},(_,i)=>"Fictional,Player"+(i+1)+",,,rotation"+(i+1)+",").join("\n");
 const {data:proposal}=await request(endpoint,{cookie:organiser,body:{event:event.id,division:rotation.id,action:"preview-external",csv}});
 assert.equal(proposal.preview.length,12);
 await request(endpoint,{cookie:organiser,body:{event:event.id,division:rotation.id,action:"import-external",csv,receipt:proposal.receipt}});
 const date=event.draft.date,courts=[1,2,3].map(i=>({id:"venue-"+i,name:"Venue "+i}));
 const book={plans:[{id:"baseline",name:"Base plan",days:[date],courts,windows:courts.map(c=>({date,court:c.id,start:540,end:1020})),
   bookings:[{id:"clinic",name:"Clinic",date,court:"venue-1",start:540,minutes:15}],rules:[],placements:[],timing:{minutes:20,rest:10}}]};
 await request("/api/event-studio/schedule",{cookie:organiser,body:{event:event.id,revision:0,eventRevision:event.revision,book}});
 const scheduleBefore=await query("SELECT revision,plan_json FROM wpu_event_schedule_drafts WHERE event_id=?",event.id);
 const before=await query("SELECT revision,published_revision,draft_json FROM wpu_studio_events WHERE id=?",event.id);
 const route=endpoint+"?event="+event.id+"&division="+rotation.id+"&revision="+event.revision+"&view=rotation-preview";
 const {data:preview}=await request(route,{cookie:organiser});
 assert.equal(preview.matchCount,18);assert.equal(preview.rounds.length,6);assert.equal(preview.minAppearances,6);assert.equal(preview.maxAppearances,6);
 assert.equal(preview.plan.status,"review");
 assert.equal((await query("SELECT count(*) AS n FROM wpu_rotation_drafts WHERE event_id=?",event.id))[0].n,0);
 const confirm={action:"confirm-rotation",event:event.id,division:rotation.id,eventRevision:event.revision,planRevision:0,receipt:preview.plan.receipt};
 await request(endpoint,{cookie:organiser,status:409,body:{...confirm,receipt:"0".repeat(64)}});
 const outsider=(await signIn("rotation-outsider","Synthetic Outsider",9)).cookie;
 const courtRoute=route.replace("rotation-preview","rotation-courts");
 await request(courtRoute,{cookie:outsider,status:404});
 await request(route,{cookie:outsider,status:404});
 await request(endpoint,{cookie:outsider,status:404,body:confirm});
 await request(route.replace("revision="+event.revision,"revision=999"),{cookie:organiser,status:409});
 await request("/api/event-studio",{cookie:organiser,status:422,body:{action:"publish",id:event.id,revision:event.revision}});
 const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   for(const width of [390,1440]){
     const ctx=await browser.newContext({viewport:{width,height:850}});
     await ctx.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
     const page=await ctx.newPage();page.setDefaultTimeout(12000);
     await page.goto(base+"/event-studio");
     await page.getByRole("button",{name:new RegExp(title)}).click();
     const select=page.getByLabel("View",{exact:true});
     if(await select.isVisible())await select.selectOption("entries");
     else{
       const navigation=page.getByRole("navigation",{name:"Tournament progress"});
       if(await navigation.isVisible())await navigation.getByRole("button",{name:/^(Players|Entries)/}).click();
       else await page.getByRole("button",{name:"Registration & payments",exact:true}).click();
     }
     await page.getByText("12 entries saved privately",{exact:true}).waitFor();
     await page.getByRole("button",{name:"Preview rounds",exact:true}).click();
     await page.getByRole("region",{name:"Private rotation preview"}).getByText("No repeated partners.",{exact:true}).waitFor();
     const region=page.getByRole("region",{name:"Private rotation preview"});
     assert.equal(await region.locator("details").count(),6);
     if(width===390)await region.getByRole("button",{name:"Save private plan",exact:true}).click();
     await region.getByText("Private plan saved.",{exact:true}).waitFor();
     assert.equal(await region.getByRole("button",{name:"Save private plan",exact:true}).count(),0);
     const courtRegion=region.getByRole("region",{name:"Rotation court suggestion"});
     await courtRegion.getByRole("button",{name:"Suggest court times",exact:true}).click();
     await courtRegion.getByText("18 matches suggested.",{exact:true}).waitFor();
     assert.equal(await courtRegion.locator("li").count(),18);
     await courtRegion.getByText(/09:15–09:35/).first().waitFor();
     if(width===390)await courtRegion.getByRole("button",{name:"Save private court plan",exact:true}).click();
     await courtRegion.getByText("Private court plan saved.",{exact:true}).waitFor();
     if(width===390){
       await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
       const publication=page.getByRole("region",{name:"轮转双打最终赛果",exact:true});
       await publication.getByRole("button",{name:"审核发布",exact:true}).click();
       // Mixed private draft is blocked; the exact server reason must be translated.
       await publication.getByRole("status").waitFor();
       assert.match(await publication.getByRole("status").innerText(),/\p{Script=Han}/u);
       await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
     }
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
     await page.getByRole("button",{name:"Edit player list",exact:true}).click();
     await page.getByRole("heading",{name:"Edit player list",exact:true}).waitFor();
     if(width===390){
       await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
       await page.getByRole("button",{name:"添加球员",exact:true}).waitFor();
       await page.getByLabel("搜索参赛者",{exact:true}).fill("Fictional Player1");
       await page.getByRole("button",{name:"清除搜索",exact:true}).click();
       await page.getByRole("button",{name:"添加球员",exact:true}).click();
       await page.getByLabel("名字",{exact:true}).fill("虚构");
       await page.getByLabel("姓氏",{exact:true}).fill("测试");
       await page.getByLabel(/拼音写法/).waitFor();
       await page.getByRole("button",{name:"取消编辑",exact:true}).click();
       await page.getByRole("button",{name:"导入 Excel 或 CSV",exact:true}).click();
       await page.getByRole("link",{name:"下载 Excel 模板",exact:true}).waitFor();
       await page.getByRole("button",{name:"预览名单",exact:true}).waitFor();
       // No player data was saved; restore the default locale for subsequent English browser proof.
       await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
       await page.getByRole("link",{name:"Download Excel template",exact:true}).waitFor();
       assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
     }

     if(width===1440){
       const nav=page.getByRole("navigation",{name:"Tournament progress"});
       if(await select.isVisible())await select.selectOption("courts");
       else if(await nav.isVisible())await nav.getByRole("button",{name:/^Courts/}).click();
       else await page.getByRole("button",{name:/^Schedule$/}).click();
       const planDetails=page.locator("details").filter({has:page.locator("summary").filter({hasText:rotation.name+" · private court plan"})});
       await planDetails.locator("summary").click();
       await planDetails.getByRole("button",{name:"Suggest court times",exact:true}).click();
       await planDetails.getByText("Private court plan saved.",{exact:true}).waitFor();
       assert.equal(await planDetails.getByRole("button",{name:"Prepare players and rounds",exact:true}).count(),1);
     }
     await ctx.close();
   }
 }finally{await browser.close();}
 const courtResult=(await request(courtRoute,{cookie:organiser})).data;
 assert.equal(courtResult.confirmation.status,"saved");
 assert.equal(courtResult.confirmation.revision,1);
 assert.equal(courtResult.status,"ready");assert.equal(courtResult.applyEligible,false);assert.equal(courtResult.bookings.length,18);
 assert.equal(courtResult.bookings[0].start,555);assert.ok(courtResult.bookings.every(b=>!b.players&&!b.official&&courts.some(c=>c.id===b.courtId)));
 assert.equal((await request(courtRoute+"&court=missing",{cookie:organiser})).data.status,"invalid");
 assert.deepEqual(await query("SELECT revision,plan_json FROM wpu_event_schedule_drafts WHERE event_id=?",event.id),scheduleBefore);
 assert.deepEqual((await query("SELECT revision FROM wpu_rotation_court_plan_audit WHERE event_id=?",event.id)).map(x=>x.revision),[1]);
 // A different saved court plan revision requires explicit review; no stale
 // receipt or second organiser can overwrite the private proposal.
 const newBook=structuredClone(book);newBook.plans[0].bookings[0].minutes=25;
 await request("/api/event-studio/schedule",{cookie:organiser,body:{event:event.id,revision:1,eventRevision:event.revision,book:newBook}});
 const revised=(await request(courtRoute,{cookie:organiser})).data;assert.equal(revised.confirmation.status,"review");assert.equal(revised.bookings[0].start,565);
 const saveCourt={action:"confirm-rotation-courts",event:event.id,division:rotation.id,eventRevision:event.revision,courtIds:revised.courtIds,receipt:revised.confirmation.receipt,planRevision:revised.confirmation.revision};
 await request(endpoint,{cookie:outsider,status:404,body:saveCourt});
 await request(endpoint,{cookie:organiser,status:409,body:{...saveCourt,receipt:"0".repeat(64)}});
 const savedCourt=(await request(endpoint,{cookie:organiser,body:saveCourt})).data;assert.equal(savedCourt.revision,2);
 await request(endpoint,{cookie:organiser,status:409,body:saveCourt});
 assert.deepEqual((await query("SELECT revision FROM wpu_rotation_court_plan_audit WHERE event_id=? ORDER BY revision",event.id)).map(x=>x.revision),[1,2]);
 await request(endpoint,{cookie:organiser,status:409,body:confirm});
 assert.deepEqual((await query("SELECT revision,action FROM wpu_rotation_draft_audit WHERE event_id=?",event.id)).map(x=>[x.revision,x.action]),[[1,"create"]]);
 assert.deepEqual(await query("SELECT revision,published_revision,draft_json FROM wpu_studio_events WHERE id=?",event.id),before);
 assert.equal((await query("SELECT count(*) AS n FROM wpu_event_registration WHERE event_id=?",event.id))[0].n,0);
 assert.equal((await query("SELECT count(*) AS n FROM wpu_tournament_runs WHERE event_id=?",event.id))[0].n,0);
 // Exercise the actual organiser HTTP contract and preserve the private event.
 const ready=(await request(courtRoute,{cookie:organiser})).data;
 const activate={...saveCourt,action:"activate-rotation-courts",receipt:ready.confirmation.receipt,planRevision:ready.confirmation.revision};
 await request(endpoint,{cookie:outsider,status:404,body:activate});
 await request(endpoint,{cookie:organiser,status:409,body:{...activate,receipt:"0".repeat(64)}});
 const active=(await request(endpoint,{cookie:organiser,body:activate})).data;
 assert.equal(active.status,"active");
 assert.equal((await query("SELECT json_array_length(booking_json) AS n FROM wpu_rotation_active_allocations WHERE event_id=?",event.id))[0].n,18);
 await request(endpoint,{cookie:organiser,status:422,body:activate});
 const activeView=(await request(courtRoute,{cookie:organiser})).data;
 assert.equal(activeView.status,"active");assert.equal(activeView.bookings.length,18);assert.ok(activeView.bookings.every(b=>!b.players));
 await request("/api/event-studio",{cookie:organiser,status:422,body:{action:"save",id:event.id,revision:event.revision,draft:{...event.draft,title:"Changed synthetic event"}}});
 await request("/api/event-studio/schedule",{cookie:organiser,status:409,body:{event:event.id,revision:2,eventRevision:event.revision,book:newBook}});
 assert.equal((await query("SELECT revision FROM wpu_event_schedule_drafts WHERE event_id=?",event.id))[0].revision,2);
 // Refresh on a real phone-width browser: the active state must survive reload.
 const activeBrowser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   const ctx=await activeBrowser.newContext({viewport:{width:390,height:850}});
   await ctx.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   await page.goto(base+"/event-studio");
   await page.getByRole("button",{name:new RegExp(title)}).click();
   const select=page.getByLabel("View",{exact:true});
   if(await select.isVisible())await select.selectOption("entries");
   else{
     const navigation=page.getByRole("navigation",{name:"Tournament progress"});
     if(await navigation.isVisible())await navigation.getByRole("button",{name:/^(Players|Entries)/}).click();
     else await page.getByRole("button",{name:"Registration & payments",exact:true}).click();
   }
   await page.getByRole("button",{name:"Preview rounds",exact:true}).click();
   const region=page.getByRole("region",{name:"Private rotation preview"}).getByRole("region",{name:"Rotation court suggestion"});
   await region.getByRole("button",{name:"Suggest court times",exact:true}).click();
   await region.getByText("Courts reserved privately.",{exact:true}).waitFor();
   assert.equal(await region.getByRole("button",{name:"Release unstarted reservations"}).count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
   await ctx.close();
 }finally{await activeBrowser.close();}
 const release={action:"release-rotation-courts",event:event.id,division:rotation.id,eventRevision:event.revision,activeRevision:active.revision};
 await request(endpoint,{cookie:outsider,status:404,body:release});
 await request(endpoint,{cookie:organiser,status:409,body:{...release,activeRevision:99}});
 assert.equal((await request(endpoint,{cookie:organiser,body:release})).data.revision,2);
 await request(endpoint,{cookie:organiser,status:409,body:release});
 assert.equal((await request(courtRoute,{cookie:organiser})).data.status,"ready");
 // Native D1: reserve again after release and exercise internal live scoring.
 const replan=(await request(courtRoute,{cookie:organiser})).data;
 assert.equal(replan.confirmation.status,"review");
 await request(endpoint,{cookie:organiser,body:{...saveCourt,receipt:replan.confirmation.receipt,planRevision:replan.confirmation.revision}});
 const reviewed=(await request(courtRoute,{cookie:organiser})).data;
 const reactivated=(await request(endpoint,{cookie:organiser,body:{...activate,receipt:reviewed.confirmation.receipt,planRevision:reviewed.confirmation.revision}})).data;
 assert.equal(reactivated.revision,3);
 const scoringRoute=route.replace("rotation-preview","rotation-scoring");
 const view=(await request(scoringRoute,{cookie:organiser})).data;
 assert.equal(view.status,"ready");assert.equal(view.totalMatches,18);assert.equal(view.standings.length,12);
 assert.ok(view.rounds[0].matches.every(m=>m.sideA.every(n=>n.includes("Fictional"))&&!m.players));
 await request(scoringRoute,{cookie:outsider,status:404});
 const body={action:"rotation-score",event:event.id,division:rotation.id,eventRevision:event.revision,runRevision:1,allocationRevision:3,
   command:{action:"score",fixture:"R1-M1",outcome:{kind:"score",a:11,b:7}}};
 await request(endpoint,{cookie:outsider,status:404,body});
 await request(endpoint,{cookie:organiser,status:422,body:{...body,command:{...body.command,finishedAt:"2030-01-01"}}});
 const actions=await Promise.all([1,2].map(async()=>{
   const response=await fetch(base+endpoint,{method:"POST",headers:{Origin:base,Cookie:organiser,"Content-Type":"application/json","cf-connecting-ip":"192.0.2.11"},body:JSON.stringify(body)});
   return {status:response.status,data:await response.json()};
 }));
 assert.deepEqual(actions.map(a=>a.status).sort(),[200,409],JSON.stringify(actions));
 assert.equal(actions.filter(a=>a.data.status==="saved").length,1,JSON.stringify(actions));
 const [scored]=await query("SELECT revision,booking_json FROM wpu_rotation_active_allocations WHERE event_id=? AND division_id=?",event.id,rotation.id);
 const first=JSON.parse(scored.booking_json).find(b=>b.id==="R1-M1");assert.equal(first.status,"complete");assert.ok(first.finishedAt);
 const afterScore=(await request(scoringRoute,{cookie:organiser})).data;
 assert.equal(afterScore.scoredMatches,1);assert.equal(afterScore.standings.filter(p=>p.wins===1).length,2);
 // Exercise score correction through the actual mobile organiser UI after
 // reload (the old preview is now locked, but the scoring desk stays reachable).
 const scoringBrowser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   const ctx=await scoringBrowser.newContext({viewport:{width:390,height:850}});
   await ctx.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   await page.goto(base+"/event-studio");
   await page.getByRole("button",{name:new RegExp(title)}).click();
   const select=page.getByLabel("View",{exact:true});
   if(await select.isVisible())await select.selectOption("entries");
   else{
     const navigation=page.getByRole("navigation",{name:"Tournament progress"});
     if(await navigation.isVisible())await navigation.getByRole("button",{name:/^(Players|Entries)/}).click();
     else await page.getByRole("button",{name:"Registration & payments",exact:true}).click();
   }
   await page.getByRole("button",{name:"Preview rounds",exact:true}).click();
   await page.getByRole("button",{name:"Open scoring desk",exact:true}).click();
   const desk=page.getByRole("region",{name:"Rotation scoring desk"});
   const match=desk.getByRole("article",{name:"R1-M1"});
   await match.getByRole("button",{name:"Correct score",exact:true}).click();
   await match.getByRole("textbox",{name:"Game 1 Side A"}).fill("7");
   await match.getByRole("textbox",{name:"Game 1 Side B"}).fill("11");
   await match.getByLabel("Reason for correction").fill("Synthetic reverse score");
   await match.getByRole("button",{name:"Save score",exact:true}).click();
   await match.getByText("7–11",{exact:true}).waitFor();
   const rehearsalWrites=[];
   const collect=request=>{if(request.method()==="POST"&&new URL(request.url()).pathname==="/api/event-studio/entries")rehearsalWrites.push(request.url());};
   page.on("request",collect);
   try{
     await desk.getByRole("button",{name:"Rehearse rotation",exact:true}).click();
     const practice=page.getByRole("dialog",{name:"Rotation rehearsal",exact:true});
     await practice.getByText("Practice only · no live results changed",{exact:true}).waitFor();
     await practice.getByRole("button",{name:"Simulate remaining matches",exact:true}).click();
     await practice.getByText(/Rehearsal complete/).waitFor();
     await practice.getByText(afterScore.totalMatches+"/"+afterScore.totalMatches+" matches scored",{exact:true}).waitFor();
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
     await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
     const chinese=page.getByRole("dialog",{name:"轮换双打演练",exact:true});
     await chinese.getByText(/演练已完成/).waitFor();
     await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
     await practice.getByRole("button",{name:"Close",exact:true}).click();
     await desk.getByText(/1\/\d+ matches scored/).waitFor();
   }finally{page.off("request",collect);}
   assert.deepEqual(rehearsalWrites,[],"Rotation practice must never write live sporting results.");

   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
   assert.equal(await page.getByRole("button",{name:"Release unstarted reservations"}).count(),0);
   await ctx.close();
 }finally{await scoringBrowser.close();}
 const [afterCorrection]=await query("SELECT booking_json FROM wpu_rotation_active_allocations WHERE event_id=?",event.id);
 assert.equal(JSON.parse(afterCorrection.booking_json).find(b=>b.id==="R1-M1").finishedAt,first.finishedAt);
 const correctedView=(await request(scoringRoute,{cookie:organiser})).data;
 assert.equal(correctedView.runRevision,3);assert.equal(correctedView.allocationRevision,5);
 assert.equal(correctedView.scoredMatches,1);
 assert.ok(correctedView.rounds[0].matches[0].sideB.every(name=>correctedView.standings.some(p=>p.name===name&&p.wins===1)));
 await request(endpoint,{cookie:organiser,status:409,body:{...release,activeRevision:5}});
 assert.deepEqual(await query("SELECT revision,published_revision,draft_json FROM wpu_studio_events WHERE id=?",event.id),before);
 // Independent synthetic rotation-only event: complete one real result,
 // explicitly review, publish, verify public page, withdraw, correct and republish.
 const smallSeed=newDivision("rotational-doubles",randomUUID(),[]);
 const small={...smallSeed,capacity:4,rotation:{...smallSeed.rotation,rounds:1,courts:1}};
 const {data:{event:finalEvent}}=await request("/api/event-studio",{cookie:organiser,status:201,body:{action:"create",organisation,
   draft:{title:"Fictional Final Rotation",date,venue:"Synthetic venue",timezone:"UTC",description:"",activities:[],divisions:[small]}}});
 const pBody={event:finalEvent.id,division:small.id,eventRevision:finalEvent.revision};
 const pQuery=endpoint+"?event="+finalEvent.id+"&division="+small.id+"&revision="+finalEvent.revision;
 const publicationRoute=pQuery+"&view=rotation-publication",finalURL="/events/"+finalEvent.slug,resultsURL=finalURL+"/results/"+small.id;
 const smallCsv=csv.split("\n").slice(0,5).join("\n");
 const {data:smallImport}=await request(endpoint,{cookie:organiser,body:{...pBody,action:"preview-external",csv:smallCsv}});
 await request(endpoint,{cookie:organiser,body:{...pBody,action:"import-external",csv:smallCsv,receipt:smallImport.receipt}});
 // Real UI regression: ordinary rotation event starts with venue courts but
 // no saved match timing. A rehearsal preference cannot resolve this state.
 const untimed=structuredClone(book);delete untimed.plans[0].timing;
 await request("/api/event-studio/schedule",{cookie:organiser,body:{event:finalEvent.id,revision:0,eventRevision:finalEvent.revision,book:untimed}});
 const timingBrowser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   const ctx=await timingBrowser.newContext({viewport:{width:390,height:850}});
   await ctx.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   await page.goto(base+"/event-studio");
   await page.getByRole("button",{name:/Fictional Final Rotation/}).click();
   const select=page.getByLabel("View",{exact:true});
   if(await select.isVisible())await select.selectOption("courts");
   else{
     const navigation=page.getByRole("navigation",{name:"Tournament progress"});
     if(await navigation.isVisible())await navigation.getByRole("button",{name:/^Courts/}).click();
     else await page.getByRole("button",{name:/^Schedule$/}).click();
   }
   const timing=page.getByRole("group",{name:"Rotation match timing",exact:true});
   await timing.waitFor();
   assert.equal(await timing.getByRole("spinbutton",{name:"Minutes per match",exact:true}).inputValue(),"20");
   assert.equal(await timing.getByRole("spinbutton",{name:"Minimum rest between matches (minutes)",exact:true}).inputValue(),"15");
   await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
   const chinese=page.getByRole("group",{name:"轮换双打比赛时间",exact:true});
   await chinese.waitFor();
   // Explicitly save even when the input values equal the displayed defaults.
   const response=page.waitForResponse(r=>r.url().includes("/api/event-studio/schedule")&&r.request().method()==="POST"&&r.ok());
   await chinese.getByRole("button",{name:"保存比赛时间设置",exact:true}).click();
   await response;
   await chinese.getByText("比赛时间设置已保存",{exact:true}).waitFor();
   const saved=(await request("/api/event-studio/schedule?event="+finalEvent.id,{cookie:organiser})).data;
   assert.deepEqual(saved.book.plans[0].timing,{minutes:20,rest:15});
   assert.deepEqual(saved.book.plans[0].courts,untimed.plans[0].courts);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
   await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
   await timing.getByText("Match timing saved",{exact:true}).waitFor();
   assert.equal(await timing.getByRole("spinbutton",{name:"Minutes per match",exact:true}).inputValue(),"20");
   await ctx.close();
 }finally{await timingBrowser.close();}

 const {data:roundPlan}=await request(pQuery+"&view=rotation-preview",{cookie:organiser});
 await request(endpoint,{cookie:organiser,body:{...pBody,action:"confirm-rotation",planRevision:roundPlan.plan.revision,receipt:roundPlan.plan.receipt}});
 const {data:smallCourt}=await request(pQuery+"&view=rotation-courts",{cookie:organiser});
 await request(endpoint,{cookie:organiser,body:{...pBody,action:"confirm-rotation-courts",courtIds:smallCourt.courtIds,planRevision:smallCourt.confirmation.revision,receipt:smallCourt.confirmation.receipt}});
 const {data:smallSaved}=await request(pQuery+"&view=rotation-courts",{cookie:organiser});
 await request(endpoint,{cookie:organiser,body:{...pBody,action:"activate-rotation-courts",courtIds:smallSaved.courtIds,planRevision:smallSaved.confirmation.revision,receipt:smallSaved.confirmation.receipt}});
 assert.equal((await request(publicationRoute,{cookie:organiser})).data.status,"invalid");
 const publicationBrowser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   const ctx=await publicationBrowser.newContext({viewport:{width:390,height:850}});
   await ctx.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   await page.goto(base+"/event-studio");
   await page.getByRole("button",{name:/Fictional Final Rotation/}).click();
   const select=page.getByLabel("View",{exact:true});
   if(await select.isVisible())await select.selectOption("entries");
   else {
     const nav=page.getByRole("navigation",{name:"Tournament progress"});
     if(await nav.isVisible())await nav.getByRole("button",{name:/^(Players|Entries)/}).click();
     else await page.getByRole("button",{name:"Registration & payments",exact:true}).click();
   }
   await page.getByRole("button",{name:"Preview rounds",exact:true}).click();
   await page.getByRole("region",{name:"Final rotation results",exact:true}).waitFor();
   await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
   const publication=page.getByRole("region",{name:"轮转双打最终赛果",exact:true});
   await publication.getByRole("button",{name:"审核发布",exact:true}).click();
   await publication.getByText("请完成所有比赛后再发布最终赛果。",{exact:true}).waitFor();
   assert.equal(await publication.getByRole("button",{name:"发布已核实赛果",exact:true}).count(),0);
   await ctx.close();
 }finally{await publicationBrowser.close();}
 await request(finalURL,{status:404});await request(resultsURL,{status:404});
 const smallScore={...pBody,action:"rotation-score",runRevision:1,allocationRevision:1,command:{action:"score",fixture:"R1-M1",outcome:{kind:"score",a:11,b:7}}};
 await request(endpoint,{cookie:organiser,body:smallScore});
 const {data:review}=await request(publicationRoute,{cookie:organiser});
 assert.equal(review.status,"review");assert.equal(review.divisions[0].matches,1);
 await request(publicationRoute,{cookie:outsider,status:404});
 const pub={...pBody,action:"publish-rotation-results",receipt:review.receipt};
 await request(endpoint,{cookie:outsider,status:404,body:pub});
 await request(endpoint,{cookie:organiser,status:409,body:{...pub,receipt:"0".repeat(64)}});
 assert.equal((await request(endpoint,{cookie:organiser,body:pub})).data.status,"published");
 const page=await request(finalURL);assert.match(page.data,/View verified results/);
 const resultPage=await request(resultsURL);assert.match(resultPage.data,/Organiser-verified rotation results/);assert.match(resultPage.data,/11–7/);
 assert.equal((await query("SELECT count(*) AS n FROM wpu_event_registration WHERE event_id=?",finalEvent.id))[0].n,0);
 const [publicRow]=await query("SELECT published_json,published_revision FROM wpu_studio_events WHERE id=?",finalEvent.id);
 assert.equal(publicRow.published_revision,finalEvent.revision);assert.ok(!publicRow.published_json.includes("entries_json")&&!publicRow.published_json.includes("actor_account_id"));
 await request(endpoint,{cookie:organiser,status:422,body:{...smallScore,runRevision:2,allocationRevision:2,command:{action:"correct",fixture:"R1-M1",outcome:{kind:"score",a:7,b:11},reason:"Synthetic correction"}}});
 const {data:liveReview}=await request(publicationRoute,{cookie:organiser});assert.equal(liveReview.status,"published");
 assert.equal((await request(endpoint,{cookie:organiser,body:{...pBody,action:"withdraw-rotation-results",receipt:liveReview.receipt}})).data.status,"withdrawn");
 await request(finalURL,{status:404});await request(resultsURL,{status:404});
 await request(endpoint,{cookie:organiser,body:{...smallScore,runRevision:2,allocationRevision:2,command:{action:"correct",fixture:"R1-M1",outcome:{kind:"score",a:7,b:11},reason:"Synthetic correction"}}});
 await request(endpoint,{cookie:organiser,status:409,body:pub});
 const {data:reReview}=await request(publicationRoute,{cookie:organiser});
 await request(endpoint,{cookie:organiser,body:{...pub,receipt:reReview.receipt}});
 assert.match((await request(resultsURL)).data,/7–11/);
 console.log("Private rotational doubles: scoped 12-player import, 18-match confirmed private plan and audited private court plan, blocked publish, phone/desktop and unchanged event revision.");
}

