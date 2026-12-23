import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
export async function verifyPaPilot({request,host,outsider,base}){
 const api="/api/event-studio/court-calls/pilot";
 await request(api,{status:401});
 await request(api,{cookie:outsider.cookie,status:403});
 let state=(await request(api,{cookie:host.cookie})).data;
 assert.equal(state.revision,0);
 const act=async(body,status=200,cookie=host.cookie)=>{
   const {data}=await request(api,{cookie,body:{revision:state.revision,...body},status});
   if(data.snapshot)state=data.snapshot;return data;
 };
 await act({action:"arm",voice:"both",mode:"natural"},409);
 await act({action:"arm",voice:"zh-Hans",mode:"natural"},409);
 await act({action:"arm",voice:"en",mode:"natural"});
 const device=randomUUID(),other=randomUUID(),{claim}=await act({action:"claim",device});
 assert.equal(claim.row.code,"DEMO-02");
 assert.doesNotMatch(JSON.stringify(state),new RegExp(claim.token));
 await act({action:"claim",device:other},409);
 await act({action:"begin",device:other,token:claim.token},409);
 for(const locale of ["en"]){
   const response=await fetch(base+api,{method:"POST",headers:{Origin:base,Cookie:host.cookie,"Content-Type":"application/json","cf-connecting-ip":"192.0.2.17"},body:JSON.stringify({action:"audio",revision:state.revision,device,token:claim.token,locale})});
   assert.equal(response.status,200);assert.match(response.headers.get("content-type"),/^audio\/mpeg/);
   assert.equal((await response.arrayBuffer()).byteLength,200);
   const revision=Number(response.headers.get("X-PA-Revision"));assert.equal(revision,state.revision+1);
   state=(await request(api,{cookie:host.cookie})).data;assert.equal(state.revision,revision);
   await act({action:"audio",device,token:claim.token,locale},409);
 }
 await act({action:"begin",device,token:claim.token});
 await act({action:"ack",device,token:claim.token,outcome:"interrupted"});
 assert.equal(state.history.at(-1).status,"interrupted");assert.equal(state.armed,false);
 await act({action:"arm",voice:"en",mode:"visual"},409);
 await act({action:"resolve",key:claim.row.key,retry:false});
 assert.equal(state.history.at(-1).status,"confirmed-by-operator");
 await act({action:"reset"});
 console.log("Persistent PA: authentication, organiser scope, same-account fencing, verified English speech adapter and unsupported Mandarin gate, duplicate generation denial, interruption and explicit reconciliation verified.");
 if(process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER!=="1")return;
 const {chromium}=await import("playwright");
 const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   const ctx=await browser.newContext();
   const split=host.cookie.indexOf("=");
   await ctx.addCookies([{name:host.cookie.slice(0,split),value:host.cookie.slice(split+1),url:"https://localhost",secure:true,httpOnly:true}]);
   const page=await ctx.newPage();
   await page.setViewportSize({width:390,height:850});
   const path="/event-studio/court-calls/pilot";
   await page.goto(base+path+"?lang=en");
   await page.getByRole("heading",{name:"Venue announcement pilot"}).waitFor();
   await page.getByLabel("Output",{exact:true}).selectOption("visual");
   await page.getByRole("button",{name:"Enable announcements",exact:true}).click();
   const receipt=code=>page.locator('[data-call-code="'+code+'"][data-call-result="visual-only"]');
   await receipt("DEMO-02").waitFor({timeout:15000});
   // Pause deliberately before reloading. The persistent receipt survives.
   await page.getByRole("button",{name:"Pause announcements",exact:true}).click();
   await page.getByRole("button",{name:"Enable announcements",exact:true}).waitFor();
   await page.reload();await receipt("DEMO-02").waitFor();
   await page.getByLabel("Display language",{exact:true}).selectOption("zh-Hans");
   await page.getByRole("heading",{name:"场馆广播试运行"}).waitFor();
   await receipt("DEMO-02").waitFor();
   assert.doesNotMatch(await page.locator(".wpu-platform-credit").innerText(),/All Rights Reserved/);
   const panel=page.locator(".wp-calls");
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.setViewportSize({width:1440,height:900});
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.getByLabel("广播语言",{exact:true}).selectOption("en");
   await page.getByLabel("输出方式",{exact:true}).selectOption("natural");
   await page.getByLabel("广播语言",{exact:true}).selectOption("zh-Hans");
   assert.equal(await page.getByLabel("输出方式",{exact:true}).inputValue(),"visual");
   assert.equal(await page.getByLabel("输出方式",{exact:true}).locator('option[value="natural"]').evaluate(el=>el.disabled),true);
   await page.getByText("普通话自然语音正在升级。",{exact:false}).waitFor();
   await page.getByRole("button",{name:"启用广播",exact:true}).click();
   for(let i=0;i<3;i++){
     await page.getByRole("button",{name:"推进 10 分钟"}).click();
     await page.getByText("09:"+String((i+1)*10),{exact:true}).waitFor();
   }
   await page.getByRole("button",{name:"结束 1 号场地比赛"}).click();
   await page.getByText("1 号场地比赛已结束",{exact:false}).waitFor();
   assert.equal(await receipt("DEMO-03").count(),0);
   await page.getByRole("button",{name:"推进 10 分钟"}).click();
   await receipt("DEMO-03").waitFor({timeout:15000});
   assert.equal(await receipt("DEMO-02").count(),1);
   await page.getByRole("button",{name:"暂停广播",exact:true}).click();
   await page.getByRole("button",{name:"启用广播",exact:true}).waitFor();
   await page.getByRole("button",{name:"重置虚构演练"}).click();
   await page.getByText("暂无广播。",{exact:true}).waitFor();
   await ctx.close();
 }finally{await browser.close();}
 console.log("Authenticated PA browser: persistent receipts across reload/language change, Mandarin, phone and desktop, exact-once visual delivery, court release/rest and reset.");
}
