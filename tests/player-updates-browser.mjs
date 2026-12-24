import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.PLAYER_UPDATES_TEST_URL||"http://localhost:3214";
assert.ok(["127.0.0.1","localhost"].includes(new URL(base).hostname),"Only isolated localhost");
const auth=await fetch(base+"/api/passport/updates");
assert.equal(auth.status,401);assert.match(auth.headers.get("cache-control")??"",/private.*no-store/);
const method=await fetch(base+"/api/passport/updates",{method:"POST"});
assert.equal(method.status,405);
const inboxAuth=await fetch(base+"/api/passport/inbox");
assert.equal(inboxAuth.status,401);assert.match(inboxAuth.headers.get("cache-control")??"",/private.*no-store/);
const inboxCrossOrigin=await fetch(base+"/api/passport/inbox",{method:"POST",headers:{"content-type":"application/json","Origin":"https://unrelated.invalid"},body:JSON.stringify({id:"1".repeat(32)})});
assert.equal(inboxCrossOrigin.status,403);
const inboxSignedOut=await fetch(base+"/api/passport/inbox",{method:"POST",headers:{"content-type":"application/json","Origin":base},body:JSON.stringify({id:"1".repeat(32)})});
assert.equal(inboxSignedOut.status,401);
const callAuth=await fetch(base+"/api/passport/calls");
assert.equal(callAuth.status,401);assert.match(callAuth.headers.get("cache-control")??"",/private.*no-store/);
const browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  let mode="initial",calls=0;
  await page.clock.install();
  await page.route("**/api/passport/updates",async route=>{
   calls++;
   assert.equal(route.request().method(),"GET");
   if(mode==="error")return route.fulfill({status:503,json:{error:"unavailable"}});
   if(mode==="signed-out")return route.fulfill({status:401,json:{error:"signin"}});
   const match={date:"2027-01-16",time:mode==="initial"?"14:30":"15:10",court:mode==="initial"?"Court 3":"Court 4"};
   return route.fulfill({status:200,json:{version:1,generatedAt:"2026-12-24T12:00:00Z",updates:[{
    key:"fictional/one",kind:"schedule-changed",event:{en:"Fictional acceptance cup","zh-Hans":"虚构验收赛事"},
    division:{en:"Open doubles","zh-Hans":"公开双打"},date:match.date,timezone:"Asia/Shanghai",match,
    previous:{date:match.date,time:"14:00",court:"Court 2"},href:"/passport/entries?event=fictional"
   }]},headers:{"cache-control":"private, no-store"}});
  });
  const marked=new Set(),records=[{id:"1".repeat(32),kind:"confirmed",eventKey:"fictional",event:{en:"Fictional acceptance cup","zh-Hans":"虚构验收赛事"},division:{en:"Open doubles","zh-Hans":"公开双打"},occurredAt:"2026-12-24T12:00:00Z",previous:false},
    {id:"2".repeat(32),kind:"schedule-changed",eventKey:"fictional",event:{en:"Fictional acceptance cup","zh-Hans":"虚构验收赛事"},division:{en:"Open doubles","zh-Hans":"公开双打"},occurredAt:"2026-12-24T12:00:00Z",previous:false}];
  await page.route("**/api/passport/inbox",async route=>{
   if(mode==="signed-out")return route.fulfill({status:401,json:{error:"signin"}});
   if(mode==="error")return route.fulfill({status:503,json:{error:"unavailable"}});
   if(route.request().method()==="POST"){
     const {id}=route.request().postDataJSON();assert.ok(records.some(n=>n.id===id));marked.add(id);
     return route.fulfill({status:200,json:{ok:true}});
   }
   const notices=records.map(n=>({...n,read:marked.has(n.id)}));
   return route.fulfill({status:200,json:{version:1,notices,unread:notices.filter(n=>!n.read).length}});
  });
  await page.route("**/api/passport/calls",async route=>route.fulfill({status:mode==="signed-out"?401:mode==="error"?503:200,json:{calls:[]}}));
  await page.goto(base+"/passport/updates",{waitUntil:"domcontentloaded"});
  await page.locator(".wp-updates-list").getByRole("heading",{name:"Schedule changed",exact:true}).waitFor();
  assert.match(await page.locator(".wp-updates-list").innerText(),/14:30.*Court 3/);
  await page.waitForFunction(()=>document.title.startsWith("My updates | "));
  assert.match(await page.locator(".wpu-platform-credit").innerText(),/Powered by Waypoint/);
  await page.getByRole("heading",{name:"Notification history"}).waitFor();
  assert.match(await page.locator(".wp-inbox-count").innerText(),/Unread: 2/);
  await page.getByRole("button",{name:"Mark as read"}).first().click();
  await page.getByText("Unread: 1",{exact:true}).waitFor();
  await page.locator(".wp-inbox-tabs").getByRole("button",{name:"Unread",exact:true}).click();
  assert.equal(await page.locator(".wp-inbox-card").count(),1);
  await page.locator(".wp-inbox-tabs").getByRole("button",{name:"All",exact:true}).click();
  assert.equal(await page.locator(".wp-inbox-card").count(),2);
  await page.getByRole("combobox").selectOption("zh-Hans");
  await page.locator(".wp-updates-list").getByRole("heading",{name:"赛程已变更",exact:true}).waitFor();
  await page.waitForFunction(()=>document.title.startsWith("我的消息 | "));
  const credit=page.locator(".wpu-platform-credit");
  assert.match(await credit.innerText(),/由 Waypoint 与 OurOwn 提供技术支持/);
  assert.doesNotMatch(await credit.innerText(),/Powered by|All Rights Reserved/);
  assert.equal(await credit.getAttribute("lang"),"zh-Hans");
  await page.getByRole("heading",{name:"消息记录"}).waitFor();
  assert.match(await page.locator(".wp-inbox-count").innerText(),/未读: 1/);
  assert.doesNotMatch(await page.locator(".wp-inbox").innerText(),/Notification history|Mark as read|Schedule changed|Unread/);
  const cn=await page.locator(".wp-updates").innerText();
  assert.match(cn,/虚构验收赛事/);assert.match(cn,/3 号场地/);assert.doesNotMatch(cn,/Schedule changed|Court 3|Open doubles|View my schedule/);
  assert.equal(await page.getByRole("link",{name:"查看我的赛程"}).getAttribute("href"),"/passport/entries?event=fictional");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"No horizontal overflow");
  mode="changed";const before=calls;
  await page.clock.fastForward(21000);
  await page.getByText(/15:10.*4 号场地/).waitFor();assert.ok(calls>before,"Automatic foreground refresh");
  mode="error";await page.getByRole("button",{name:"刷新消息",exact:true}).click();
  await page.locator(".wp-updates > [role=status]").filter({hasText:"暂时无法查看消息"}).waitFor();
  assert.equal(await page.locator(".wp-updates-card").count(),0,"No stale actionable cards after failure");
  assert.equal(await page.locator(".wp-inbox-card").count(),0,"No stale inbox after parent failure");
  mode="signed-out";await page.getByRole("button",{name:"刷新消息",exact:true}).click();
  await page.getByRole("status").filter({hasText:"请登录"}).waitFor();
  assert.equal(await page.locator(".wp-updates-card").count(),0);
  const count=calls;await page.clock.fastForward(45000);assert.equal(calls,count,"No polling after signed out");
  // Persisted Mandarin on cold navigation, including delayed streamed metadata.
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByRole("status").filter({hasText:"请登录"}).waitFor();
  await page.waitForFunction(()=>document.title.startsWith("我的消息 | ")&&document.documentElement.lang==="zh-Hans");
  await page.evaluate(()=>{document.title="My updates | World Pickleball Union";});
  await page.waitForFunction(()=>document.title.startsWith("我的消息 | "));
  assert.match(await page.locator(".wpu-platform-credit").innerText(),/由 Waypoint 与 OurOwn 提供技术支持/);
  await page.close();console.log("PASS: private signed-out boundary and simulated bilingual updates at "+width+"px");
 }
}finally{await browser.close();}

