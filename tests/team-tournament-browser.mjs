import assert from "node:assert/strict";
import { chromium } from "playwright";

const width=Number(process.argv[2]??390),port=Number(process.env.WPU_SOLO_PORT??3100);
const base="http://localhost:"+port;
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
const page=await browser.newPage({viewport:{width,height:900}});
page.setDefaultTimeout(8000);
const btn=(name,within=page)=>within.getByRole("button",{name,exact:true});
const heading=(name)=>page.getByRole("heading",{name,exact:true});
const errors=[],writes=[],navigations=[],documentRequests=[];
page.on("pageerror",e=>errors.push(e.message));
try{
  await page.goto(base+"/_solo");
  await btn("Switch to Organiser Passport").click();
  await page.getByText("Test Organiser",{exact:true}).first().waitFor();
  await page.goto(base+"/event-studio");
  await page.getByRole("button",{name:/^Team Practice Cup/}).click();
  await page.getByText("Team Practice Cup",{exact:true}).waitFor();
  page.on("request",r=>{if(!["GET","HEAD","OPTIONS"].includes(r.method())&&new URL(r.url()).pathname.startsWith("/api/"))writes.push(r.url());});
  // A history.replaceState bookmark emits framenavigated in Playwright, but
  // must not reload the document, lose the event, or send a sporting write.
  await page.waitForURL(url=>url.pathname==="/event-studio"&&!!url.searchParams.get("event")&&!!url.searchParams.get("division"));
  const bookmark=new URL(page.url());
  const documentMarker=await page.evaluate(()=>{
    window.__wpuRehearsalDocument=crypto.randomUUID();
    return window.__wpuRehearsalDocument;
  });
  page.on("request",r=>{if(r.isNavigationRequest()&&r.resourceType()==="document"&&r.frame()===page.mainFrame())documentRequests.push(r.url());});
  page.on("framenavigated",f=>{if(f===page.mainFrame())navigations.push(f.url());});
  await btn("Rehearse").click();
  await btn("Try team event rehearsal").click();
  await btn("Pools + knockout").click();
  await heading("Pools + knockout").waitFor();
  await page.getByText("6 teams · 2 pools of 3, 3. The top two in each pool reach the semifinals.",{exact:true}).waitFor();
  await btn("Open tournament draw").click();
  assert.equal(await btn("Create semifinals").count(),0);
  const bracket=page.getByRole("region",{name:"Knockout bracket"});
  const final=bracket.getByRole("region",{name:"Final",exact:true});
  await bracket.getByText("Pool A #1",{exact:true}).waitFor();
  await btn("Winner of Semifinal 1",final).waitFor();
  await btn("Winner of Semifinal 2",final).waitFor();
  if(width>640){
    await page.waitForFunction(()=>document.querySelector('[aria-label="Knockout bracket"] .es-ladder-connectors path')?.getAttribute("d")?.split("M ").length===3);
  }else{
    assert.ok((await final.boundingBox()).y>(await bracket.getByRole("region",{name:"Semifinals"}).boundingBox()).y);
  }
  await btn("Open Manshi vs Summit").click();
  await heading("Manshi vs Summit").waitFor();
  await page.getByText("Pools + knockout · Pool A · Round 1 · 5 matches · Fictional rosters",{exact:true}).waitFor();
  await btn("Open players").click();
  for(const team of ["Manshi","Summit"]){
    await btn("Build "+team+" lineup").click();
    const dialog=page.getByRole("dialog",{name:team+" captain lineup"});
    await btn("Fill sample lineup",dialog).click();
    await btn("Submit "+team+" lineup",dialog).click();
  }
  await btn("Review draw").click();
  await btn("Lock and reveal lineups").click();
  await btn("Open courts").click();
  await page.waitForURL(url=>url.searchParams.get("step")==="rehearse"&&url.searchParams.get("view")==="courts");
  await btn("Assign courts").click();
  await btn("Simulate remaining scheduled matches").click();
  await btn("Review results").click();
  await btn("Verify rehearsal result").click();
  await btn("Back to tournament").click();
  const poolA=page.getByRole("table",{name:"Pool A standings"});
  const poolB=page.getByRole("table",{name:"Pool B standings"});
  const pointCell=table=>async(team)=>table.getByRole("row").filter({has:page.getByRole("rowheader",{name:new RegExp("^"+team+" ")})}).getByRole("cell").nth(2).innerText();
  await poolA.getByRole("columnheader",{name:"Points earned"}).waitFor();
  assert.equal(await pointCell(poolA)("Manshi"),"3");
  assert.equal(await pointCell(poolA)("Summit"),"0");
  await page.getByText("1 of 9 fixtures verified · Fictional rosters",{exact:true}).waitFor();
  await btn("Simulate pool stage").click();
  assert.equal(await poolA.getByText("Qualified",{exact:true}).count(),2);
  assert.equal(await poolB.getByText("Qualified",{exact:true}).count(),2);
  assert.equal(await pointCell(poolA)("Manshi"),"6");
  assert.equal(await pointCell(poolB)("Metro"),"3");
  await btn("Create semifinals").click();
  await btn("Open Manshi vs Metro",bracket).waitFor();
  await btn("Open Hive vs Summit",bracket).waitFor();
  assert.equal(await final.getByText("Manshi",{exact:true}).count(),0);
  assert.equal(await btn("Create final").count(),0);
  await btn("View Manshi vs Summit").click();
  await page.getByText("Scores are locked because the next stage was created.",{exact:true}).waitFor();
  assert.equal(await btn("Correct score").count(),0);
  await btn("Back to tournament").click();
  await btn("Simulate semifinals").click();
  await final.getByText("Manshi",{exact:true}).waitFor();
  await final.getByText("Hive",{exact:true}).waitFor();
  await btn("Create final").click();
  await btn("Open Manshi vs Hive",bracket).waitFor();
  await btn("Simulate final").click();
  await heading("Tournament results").waitFor();
  await page.getByText("Manshi wins the tournament.",{exact:true}).waitFor();
  await page.getByText("9 of 9 fixtures verified · Fictional rosters",{exact:true}).waitFor();
  const tournamentResults=page.getByRole("region",{name:"Tournament results"});
  await btn("Open Manshi vs Hive",tournamentResults).click();
  const winningPair=page.getByRole("listitem",{name:"Men’s Doubles · 35+"}).locator(".es-team-winning-players");
  await winningPair.getByText("Kai Lin",{exact:true}).waitFor();
  await winningPair.getByText("Ben Zhou",{exact:true}).waitFor();
  assert.equal(await winningPair.locator(".es-player-avatar").count(),2);
  await btn("Back to tournament").click();
  assert.equal(await final.getByText("Winner",{exact:true}).count(),1);
  await btn("Single fixture").click();
  await heading("Manshi vs Hive").waitFor();
  await btn("Pools + knockout").click();
  await page.getByText("9 of 9 fixtures verified · Fictional rosters",{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  assert.deepEqual(writes,[]);
  await page.waitForURL(url=>url.searchParams.get("step")==="rehearse"&&url.searchParams.get("event")===bookmark.searchParams.get("event"));
  assert.deepEqual(documentRequests,[],"Team rehearsal requested a new main document");
  assert.equal(await page.evaluate(()=>window.__wpuRehearsalDocument),documentMarker,"Team rehearsal replaced the document");
  assert.ok(navigations.some(raw=>new URL(raw).searchParams.get("view")==="courts"),"Court rehearsal must update the URL bookmark");
  for(const raw of navigations){
    const url=new URL(raw);
    assert.equal(url.origin,bookmark.origin);
    assert.equal(url.pathname,bookmark.pathname);
    assert.equal(url.searchParams.get("event"),bookmark.searchParams.get("event"),"Rehearsal left its event");
    assert.equal(url.searchParams.get("division"),bookmark.searchParams.get("division"),"Rehearsal lost its selected division");
  }
  assert.deepEqual(errors,[]);
  console.log("Six-team tournament browser acceptance passed at "+width+" px.");
}finally{await browser.close();}
