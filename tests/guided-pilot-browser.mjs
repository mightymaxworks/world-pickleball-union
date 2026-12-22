import {divisionSwitcher} from "./division-switcher-helper.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyGuidedPilotBrowser({base,host,staff}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  const context=await browser.newContext({viewport:{width:390,height:850}});
  async function setFixtureCookie(cookie){
    const [name,...value]=cookie.split("=");
    await context.clearCookies();
    await context.addCookies([{name,value:value.join("="),url:"https://localhost",secure:true,httpOnly:true}]);
  }
  try{
    await setFixtureCookie(host.cookie);
    const page=await context.newPage();
    await page.goto(base+"/workspaces/organiser-application");
    await page.getByRole("link",{name:"Open my Event Studio"}).click();
    await page.getByRole("heading",{name:"Your events"}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.getByText(/Your drafts and published events will appear here/).waitFor();
    assert.equal(await page.getByRole("button",{name:"Open sample rehearsal"}).count(),0);
    await page.getByText("Learn how doubles and team events work",{exact:true}).click();
    await page.getByText("How to set up doubles",{exact:true}).click();
    await page.getByText(/partner confirms through WPU Passport/).waitFor();
    await page.getByText("How to set up a team event",{exact:true}).click();
    await page.getByText(/Captains submit lineups in the separate Captain Desk/).waitFor();
    await page.getByRole("button",{name:"Singles One player per entry",exact:true}).click();
    assert.deepEqual(await page.getByLabel("First division").locator("option").evaluateAll(options=>options.map(o=>o.value)),
      ["singles","mens-singles","womens-singles","doubles","mens-doubles","womens-doubles","mixed","rotational-doubles","team"]);
    assert.equal(await page.getByLabel("First division").inputValue(),"singles");
    assert.deepEqual(await page.getByLabel("Draw format").locator("option").evaluateAll(options=>options.map(o=>o.value)),["round-robin","pools","single-elimination","double-elimination"]);
    await page.getByLabel("Tournament name").fill("Phone organiser pilot");
    await page.getByLabel("Date",{exact:true}).fill(new Date(Date.now()+6*86400000).toISOString().slice(0,10));
    await page.getByLabel("Venue",{exact:true}).fill("Fictional Phone Courts");
    await page.getByLabel("First division").selectOption("womens-singles");
    await page.getByRole("button",{name:"Create private draft"}).click();
    const privateGuide=page.getByRole("region",{name:"Tournament guide"});
    await privateGuide.getByRole("heading",{name:"Prepare your event privately"}).waitFor();
    await privateGuide.getByRole("button",{name:"Prepare entries",exact:true}).waitFor();
    await privateGuide.getByRole("button",{name:"Open court board privately",exact:true}).waitFor();
    await privateGuide.getByRole("button",{name:"Preview draw",exact:true}).waitFor();
    // The fictional draft is accessible directly, even when a bookmarked Live
    // URL is requested. No publication or score permission is granted by the URL.
    await page.getByRole("button",{name:"Go to court board",exact:true}).click();
    await page.waitForURL(url=>url.searchParams.get("view")==="courts"&&url.searchParams.get("step")==="prepare");
    const privateLink=new URL(page.url());
    assert.ok(privateLink.searchParams.get("event"));
    assert.ok(privateLink.searchParams.get("division"));
    await page.getByText("Private planning.",{exact:true}).waitFor();
    await page.reload();
    await page.getByText("Private planning.",{exact:true}).waitFor();
    assert.equal(await page.getByLabel("View",{exact:true}).inputValue(),"courts");
    // An expired session keeps the intended private workspace through sign-in;
    // the signed-out page exposes no private planning content. Use the isolated
    // fixture cookie to represent completed authentication, never a live account.
    await context.clearCookies();
    await page.goto(privateLink.href);
    const signIn=page.getByRole("link",{name:"Sign in to WPU",exact:true});
    await signIn.waitFor();
    assert.equal(await page.getByText("Private planning.",{exact:true}).count(),0);
    await signIn.click();
    await page.getByRole("heading",{name:"Sign in",exact:true}).waitFor();
    const returnLink=page.getByRole("link",{name:/Back to Event Studio/});
    const returnUrl=new URL(await returnLink.getAttribute("href"),base);
    assert.equal(returnUrl.pathname,"/event-studio");
    for(const key of ["event","step","view","division"])assert.equal(returnUrl.searchParams.get(key),privateLink.searchParams.get(key));
    await setFixtureCookie(host.cookie);
    await page.goto(returnUrl.href); // Verification uses a document navigation.
    await page.getByText("Private planning.",{exact:true}).waitFor();
    assert.equal(await page.getByLabel("View",{exact:true}).inputValue(),"courts");
    assert.equal(new URL(page.url()).searchParams.get("event"),privateLink.searchParams.get("event"));
    privateLink.searchParams.set("step","live");
    await page.goto(privateLink.href);
    await page.getByText("Private planning.",{exact:true}).waitFor();
    await page.waitForURL(url=>url.searchParams.get("step")==="prepare");
    for(const width of [320,1440,390]){
      await page.setViewportSize({width,height:850});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    }
    await page.getByLabel("View",{exact:true}).selectOption("home");
    await privateGuide.getByRole("button",{name:"Set up venue courts",exact:true}).waitFor();
    await privateGuide.getByRole("button",{name:"Set up venue courts",exact:true}).click();
    await page.getByRole("heading",{name:"Venue & courts"}).waitFor();
    await page.getByRole("button",{name:"Save venue courts",exact:true}).click();
    await page.getByText("Venue courts saved",{exact:true}).waitFor();
    await page.getByLabel("View",{exact:true}).selectOption("home");
    await page.getByRole("region",{name:"Tournament guide"}).getByRole("button",{name:"Review & publish"}).click();
    await page.getByRole("button",{name:"Publish event page",exact:true}).click();
    await page.getByRole("button",{name:"Publish event",exact:true}).click();
    await page.getByText("Share the event",{exact:true}).waitFor();
    await page.getByRole("region",{name:"Tournament guide"}).getByRole("button",{name:"Set up registration"}).first().click();
    await page.getByText("for this tournament pilot.",{exact:false}).waitFor();
    assert.equal(await page.getByLabel("Entry payment",{exact:true}).count(),0);
    await page.getByLabel("Entry deadline date").fill(new Date(Date.now()+4*86400000).toISOString().slice(0,10));
    await page.getByLabel(/Deadline time/).selectOption("10");
    await page.getByLabel(/Organiser contact email/).fill("phone-organiser@solo.wpu.test");
    await page.getByRole("button",{name:"Save registration settings"}).click();
    await page.goto(base+"/event-studio?workspace=mine");
    await page.getByRole("button",{name:/Phone organiser pilot/}).click();
    const guide=page.getByRole("region",{name:"Tournament guide"});
    await guide.getByRole("button",{name:"Review opening"}).click();
    await page.getByRole("button",{name:"Confirm and open registration"}).click();
    await page.getByText("Ready to invite players",{exact:true}).waitFor();
    await page.goto(base+"/event-studio?workspace=mine");
    await page.getByRole("button",{name:/Phone organiser pilot/}).click();
    await guide.getByRole("button",{name:"Share the event link"}).waitFor();
    await guide.getByText("See the full walkthrough",{exact:true}).click();
    await guide.getByRole("button",{name:"Hide guide for this visit"}).click();
    await page.getByRole("button",{name:"Show tournament guide"}).click();
    await guide.getByRole("button",{name:"Share the event link"}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await setFixtureCookie(staff);
    await page.goto(base+"/workspaces/tournament-admin#approved-organisers");
    await page.getByRole("heading",{name:"Approved organisers",exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.getByRole("link",{name:"Competition enquiries",exact:true}).click();
    await page.getByRole("heading",{name:"Competition enquiries",exact:true}).waitFor();
    assert.equal(await page.getByRole("heading",{name:"Approved organisers",exact:true}).count(),0);
  }finally{await browser.close();}
  console.log("Mobile guided pilot created and published Women’s Singles, opened Players, and separated admin tabs including an old bookmarked link.");
}

export async function verifyEventDayOverview({base,host,event,ready}){
  assert.ok(["127.0.0.1","localhost"].includes(new URL(base).hostname));
  assert.equal(event.draft.title,"Pools Only Singles Trial");
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const context=await browser.newContext({viewport:{width,height:900}});
      const [name,...value]=host.cookie.split("=");
      await context.addCookies([{name,value:value.join("="),url:"https://localhost",secure:true,httpOnly:true}]);
      const page=await context.newPage();
      await page.goto(base+"/event-studio?event="+event.id+"&step=live");
      const status=page.getByLabel("Event status");
      await status.getByText("Page published",{exact:true}).waitFor();
      await status.getByText("Online registration closed",{exact:true}).waitFor();
      await status.getByText(ready?"Court scoring enabled":"Court scoring locked",{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      if(!ready){
        const action=page.getByRole("complementary",{name:"Assign courts"});
        await action.getByText("2 matches need courts and start times.",{exact:true}).waitFor();
        assert.equal(await page.getByRole("button",{name:/^open courts$/i}).count(),1);
        await page.getByText(/^Scoring checklist ·/).waitFor();
        assert.equal(await page.getByRole("button",{name:"Continue rehearsal",exact:true}).isVisible(),false);
        await action.getByRole("button",{name:"Open Courts",exact:true}).click();
      }else{
        await page.getByRole("heading",{name:"Next score",exact:true}).waitFor();
        await page.getByRole("button",{name:"Share event",exact:true}).click();
        const panel=page.getByRole("dialog",{name:"Share event"});
        await panel.getByRole("link",{name:"Open public page",exact:true}).waitFor();
        await page.keyboard.press("Escape");
        await panel.waitFor({state:"hidden"});
      }
      await context.close();
    }
    console.log("Event day overview passed on phone and desktop with scoring "+(ready?"enabled":"locked"));
  }finally{await browser.close();}
}

export async function verifyCompletedResultBrowser({base,host,event}){
  assert.ok(["127.0.0.1","localhost"].includes(new URL(base).hostname));
  assert.equal(event.draft.title,"Completed Results Trial");
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const context=await browser.newContext({viewport:{width:390,height:850}});
    const [name,...value]=host.cookie.split("=");
    await context.addCookies([{name,value:value.join("="),url:"https://localhost",secure:true,httpOnly:true}]);
    const page=await context.newPage();
    await page.goto(base+"/event-studio?event="+event.id+"&step=live");
    const matches=page.getByRole("region",{name:"Matches",exact:true});
    await matches.getByText("Court unassigned",{exact:true}).first().waitFor();
    await matches.getByLabel("Find a match").fill("test entrant");
    await matches.getByRole("button",{name:"Record result",exact:true}).first().click();
    const editor=page.getByRole("dialog",{name:"Enter score"});
    await editor.getByRole("spinbutton").nth(0).fill("11");
    await editor.getByRole("spinbutton").nth(1).fill("7");
    await editor.getByRole("checkbox").check();
    await editor.getByRole("button",{name:"Save score",exact:true}).click();
    await editor.waitFor({state:"hidden"});
    await matches.getByRole("button",{name:"Scored",exact:true}).click();
    await matches.getByRole("button",{name:"Correct score",exact:true}).waitFor();
    await matches.getByText("Court unassigned",{exact:true}).waitFor();
    assert.equal(await matches.getByLabel("Find a match").inputValue(),"test entrant");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }finally{await browser.close();}
}

export async function verifyFlexibleScoringBrowser({base,host,event,stage}){
  assert.ok(["127.0.0.1","localhost"].includes(new URL(base).hostname));
  assert.equal(event.draft.title,"Flexible Scoring Trial");
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const context=await browser.newContext({viewport:{width:stage==="exception"?1440:390,height:900}});
    const [name,...value]=host.cookie.split("=");
    await context.addCookies([{name,value:value.join("="),url:"https://localhost",secure:true,httpOnly:true}]);
    const page=await context.newPage();
    await page.goto(base+"/event-studio?event="+event.id+"&step=live");
    const matches=page.getByRole("region",{name:"Matches",exact:true});
    const standings=page.locator("#es-score-standings");
    await matches.waitFor();
    if(stage==="exception")await standings.waitFor();
    await matches.getByLabel("Find a match").fill("test entrant");
    await matches.getByRole("button",{name:"Record result",exact:true}).first().click();
    const editor=page.getByRole("dialog",{name:"Enter score"});
    const fill=async(game,a,b)=>{
      const inputs=editor.getByRole("spinbutton",{name:new RegExp("^Game "+game+" score for ")});
      assert.equal(await inputs.count(),2);
      const aBox=await inputs.nth(0).boundingBox(),bBox=await inputs.nth(1).boundingBox();
      assert.ok(aBox&&bBox&&aBox.height>=44&&bBox.height>=44,"Score fields must be large touch targets");
      assert.ok(Math.abs(aBox.y-bBox.y)<=2&&aBox.x+aBox.width<=bBox.x+1,"Opposing scores must align side by side without overlap");
      assert.ok(aBox.x>=0&&bBox.x+bBox.width<=(stage==="exception"?1440:390)+1,"Both score fields must fit the viewport");
      await inputs.nth(0).fill(String(a));
      await inputs.nth(1).fill(String(b));
    };
    if(stage==="exception"){
      await fill(1,5,21);
      await editor.getByRole("checkbox").check();
      await editor.getByRole("button",{name:"Save score",exact:true}).click();
      await editor.getByRole("alert").filter({hasText:"Use different rules for this match"}).waitFor();
      await editor.getByRole("button",{name:"Use different rules for this match"}).click();
      const rules=editor.getByRole("group",{name:"Rules actually played"});
      await rules.getByLabel("Scoring method").selectOption("rally");
      await rules.getByLabel("Play to").fill("21");
      await rules.getByLabel("Why did this match use different rules?").fill("The desk agreed to rally to 21.");
      await editor.getByText(/Saving confirms this score as played/).waitFor();
      await editor.getByRole("button",{name:"Save score as played"}).click();
    }else{
      await editor.getByText("Best of three · Rally to 21 · win by 2",{exact:true}).waitFor();
      await fill(1,21,8);
      await editor.getByRole("button",{name:"Add game 2",exact:true}).click();
      await fill(2,12,21);
      await editor.getByText("Games won 1–1",{exact:true}).waitFor();
      await editor.getByRole("button",{name:"Add game 3",exact:true}).click();
      await editor.getByRole("button",{name:"Remove last game"}).click();
      await editor.getByRole("button",{name:"Add game 3",exact:true}).click();
      await fill(3,21,9);
      await editor.getByRole("button",{name:"Save score",exact:true}).click();
    }
    await editor.waitFor({state:"hidden"});
    if(stage==="series")await page.getByRole("group",{name:"Match desk view"}).getByRole("button",{name:"Standings"}).click();
    await standings.getByText("1 of 1 matches scored",{exact:false}).waitFor();
    // The winner's totals must be available through the visible compact-table
    // entry action on mobile, and the wide table must retain the same totals.
    const expected=stage==="exception"?[21,5]:[54,38];
    const winner=standings.locator(".es-responsive-standings tbody tr").first();
    const entry=winner.getByRole("button",{name:/Standings details$/});
    await standings.getByText("Select an entry to view all statistics.",{exact:true}).first().waitFor();
    await entry.waitFor();
    assert.ok((await entry.boundingBox()).height>=47,"Standings details must be a 48px action");
    const totals=winner.locator(".es-standing-for-against");
    assert.equal((await totals.textContent()).trim(),expected.join("–"),"Winning entry keeps exact for/against totals");
    if(stage==="exception")await totals.waitFor({state:"visible"});
    const detailsWrites=[];
    const observeDetails=request=>{if(request.method()==="POST"&&new URL(request.url()).pathname.startsWith("/api/event-studio"))detailsWrites.push(request.url());};
    page.on("request",observeDetails);
    try{
      await entry.click();
      assert.equal(await entry.getAttribute("aria-expanded"),"true");
      const details=standings.locator(".es-standing-details");
      await details.waitFor({state:"visible"});
      for(const [label,value] of [["Points for",expected[0]],["Points against",expected[1]],["Point difference","+"+(expected[0]-expected[1])]]){
        await details.getByText(label,{exact:true}).locator("..").getByText(String(value),{exact:true}).waitFor({state:"visible"});
      }
      await entry.click();
      await details.waitFor({state:"detached"});
      assert.equal(await entry.getAttribute("aria-expanded"),"false");
    }finally{page.off("request",observeDetails);}
    assert.deepEqual(detailsWrites,[],"Viewing standings does not send sporting commands");
    if(stage==="series")await page.getByRole("group",{name:"Match desk view"}).getByRole("button",{name:"Matches"}).click();
    assert.equal(await matches.getByLabel("Find a match").inputValue(),"test entrant");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }finally{await browser.close();}
}

export async function verifyMultiDivisionSetupBrowser({base,host}){
  assert.ok(["127.0.0.1","localhost"].includes(new URL(base).hostname));
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  const title="Fictional Four-Division Weekend";
  try{
    const phone=await browser.newContext({viewport:{width:390,height:850}});
    const [name,...value]=host.cookie.split("=");
    await phone.addCookies([{name,value:value.join("="),url:"https://localhost",secure:true,httpOnly:true}]);
    const page=await phone.newPage();
    await page.goto(base+"/event-studio?workspace=mine");
    await page.getByRole("button",{name:/Multi-division tournament/}).click();
    await page.getByLabel("Tournament name").fill(title);
    const date=new Date(Date.now()+9*86400000).toISOString().slice(0,10);
    const dayTwo=new Date(Date.now()+10*86400000).toISOString().slice(0,10);
    await page.getByLabel("First day").fill(date);
    await page.getByLabel("Venue",{exact:true}).fill("Fictional Weekend Courts");
    await page.getByRole("button",{name:"Choose divisions",exact:true}).click();
    const categories=page.getByRole("group",{name:"Categories",exact:true});
    for(const label of ["Open Singles","Women’s Singles","Mixed Doubles","Team event"])await categories.getByLabel(label,{exact:true}).check();
    await page.getByRole("group",{name:"Age brackets"}).getByLabel("35+",{exact:true}).check();
    const preview=page.getByRole("group",{name:/Preview · /});
    for(const label of [/^Open singles 35\+/i,/^Women.s Singles(?! 35)/i,/^Open mixed doubles 35\+/i])
      await preview.locator("label").filter({hasText:label}).getByRole("checkbox").uncheck();
    await page.getByRole("button",{name:"Add 4 divisions to draft"}).click();
    await page.getByRole("button",{name:"Set division rules"}).click();
    await page.getByText("Set shared scoring rules",{exact:true}).click();
    const poolRules=page.locator("fieldset.es-rules-stage").filter({has:page.getByText("Pool matches",{exact:true})});
    await poolRules.getByRole("combobox").filter({has:page.locator('option[value="rally15"]')}).selectOption("rally15");
    await page.getByRole("button",{name:"Apply to singles and doubles"}).click();
    await page.getByRole("status").filter({hasText:"Scoring rules applied"}).waitFor();
    const mixed=page.locator("details.es-multi-panel").filter({has:page.locator("summary").filter({hasText:/Open mixed doubles/i})});
    await mixed.locator("summary").first().click();
    await mixed.getByLabel("Draw format").selectOption("single-elimination");
    await page.getByRole("button",{name:"Review tournament"}).click();
    assert.equal(await page.getByRole("button",{name:"Create draft and plan courts"}).isEnabled(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const created=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/event-studio"&&
      response.request().method()==="POST"&&response.request().postDataJSON().action==="create");
    await page.getByRole("button",{name:"Create draft and plan courts"}).click();
    const {event}=await (await created).json();
    assert.equal(event.publishedRevision,null);
    assert.deepEqual(new Set(event.draft.divisions.map(d=>d.kind)),new Set(["singles","womens-singles","mixed","team"]));
    assert.equal(event.draft.divisions.find(d=>d.kind==="womens-singles").minimumAge,35);
    assert.equal(event.draft.divisions.find(d=>d.kind==="mixed").format,"single-elimination");
    assert.ok(event.draft.divisions.filter(d=>d.kind!=="team").every(d=>d.matchFormats.rules.pool.target===15));
    assert.equal((await phone.request.get(base+"/events/"+event.slug)).status(),404);
    await page.getByRole("heading",{name:"Venue & courts"}).waitFor();
    await page.getByLabel("New day").fill(dayTwo);
    await page.getByRole("button",{name:"Add day",exact:true}).click();
    await page.getByLabel("New court").fill("Weekend Centre Court");
    await page.getByRole("button",{name:"Add court",exact:true}).click();
    await page.getByText("Venue courts saved",{exact:true}).waitFor();
    const workspace=await (await phone.request.get(base+"/api/event-studio/schedule?event="+event.id)).json();
    assert.deepEqual(workspace.book.plans[0].days,[date,dayTwo]);
    assert.ok(workspace.book.plans[0].courts.some(c=>c.name==="Weekend Centre Court"));
    await page.getByRole("button",{name:"Back to court board",exact:true}).click();
    await page.getByRole("heading",{name:"Plan courts and matches",exact:true}).waitFor();
    await page.getByRole("button",{name:"Preview schedule",exact:true}).waitFor({state:"visible"});
    assert.equal(await page.getByRole("button",{name:"Publish schedule",exact:true}).count(),0);
    assert.equal((await phone.request.get(base+"/events/"+event.slug)).status(),404);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.getByLabel("View",{exact:true}).selectOption("home");
    // Open the selected division's setup via the guide, then switch divisions
    // while the first form is open. The old form must not be editable.
    const privateSwitcher=divisionSwitcher(page);
    const first=event.draft.divisions.find(d=>d.kind==="singles");
    const second=event.draft.divisions.find(d=>d.kind==="womens-singles");
    const teamDivision=event.draft.divisions.find(d=>d.kind==="team");
    await privateSwitcher.getByRole("button",{name:first.name,exact:true}).click();
    await page.getByRole("region",{name:"Tournament guide"}).getByRole("button",{name:"Prepare entries",exact:true}).click();
    await page.getByRole("heading",{name:first.name,exact:true}).waitFor();
    await page.getByLabel("Entry deadline date",{exact:true}).waitFor();
    await privateSwitcher.getByRole("button",{name:second.name,exact:true}).click();
    await page.getByRole("heading",{name:first.name,exact:true}).waitFor({state:"hidden"});
    await page.getByRole("heading",{name:second.name,exact:true}).waitFor();
    await page.getByLabel("View",{exact:true}).selectOption("home");
    await privateSwitcher.getByRole("button",{name:teamDivision.name,exact:true}).click();
    const teamSetup=page.getByRole("region",{name:"Team event setup",exact:true});
    await teamSetup.getByRole("button",{name:"Change team rules",exact:true}).click();
    await teamSetup.getByRole("group",{name:"Team rules",exact:true}).waitFor();
    const teamFormat=teamSetup.locator('select:has(option[value="single-elimination"])');
    assert.equal(await teamFormat.count(),1,"exactly one team competition format control");
    await teamFormat.selectOption("single-elimination");
    assert.equal(await teamFormat.inputValue(),"single-elimination");
    await teamSetup.getByText(/Teams and seed order · 4 teams/).click();
    await teamSetup.getByRole("button",{name:"Remove seed 4",exact:true}).click();
    await teamSetup.getByRole("button",{name:"Remove seed 3",exact:true}).click();
    const synced=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/event-studio"&&
      response.request().method()==="POST"&&response.request().postDataJSON().action==="save"&&response.ok());
    await teamSetup.getByRole("button",{name:"Save private team rules",exact:true}).click();
    const {event:saved}=await (await synced).json();
    assert.equal(saved.draft.divisions.find(d=>d.id===teamDivision.id).format,"single-elimination");
    assert.equal(saved.draft.divisions.find(d=>d.id===teamDivision.id).capacity,2);
    await page.getByRole("region",{name:"Tournament guide"}).getByRole("button",{name:"Review & publish",exact:true}).click();
    await page.getByRole("button",{name:"Publish event page",exact:true}).click();
    await page.getByRole("button",{name:"Publish event",exact:true}).click();
    await page.getByText("Share the event",{exact:true}).waitFor();
    const categoryControl=divisionSwitcher(page);
    assert.equal(await categoryControl.getByRole("button").count(),4);
    assert.equal(await categoryControl.getByRole("combobox").count(),0);
    const guide=page.getByRole("region",{name:"Tournament guide",exact:true});
    const teamName=event.draft.divisions.find(d=>d.kind==="team").name;
    const singlesName=event.draft.divisions.find(d=>d.kind==="singles").name;
    await categoryControl.getByRole("button",{name:teamName,exact:true}).click();
    await guide.getByRole("heading",{name:"Run the team division",exact:true}).waitFor();
    assert.equal(await guide.getByRole("combobox",{name:"Guide division"}).count(),0);
    await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
    await page.getByRole("region",{name:"赛事指南",exact:true}).getByRole("heading",{name:"管理团体组别",exact:true}).waitFor();
    await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
    await categoryControl.getByRole("button",{name:singlesName,exact:true}).click();
    await guide.getByRole("heading",{name:"Run the team division",exact:true}).waitFor({state:"hidden"});
    const spectator=await browser.newPage({viewport:{width:1440,height:900}});
    await spectator.goto(base+"/events/"+event.slug);
    const categoryLinks=spectator.getByRole("navigation",{name:"Division categories"});
    await categoryLinks.getByRole("link",{name:"Teams · 1"}).click();
    await spectator.getByRole("heading",{name:"Teams",exact:true}).waitFor();
    await categoryLinks.getByRole("link",{name:"Singles · 2"}).click();
    await spectator.getByRole("heading",{name:/Women.s Singles 35\+/i}).waitFor();
    await spectator.getByText("Registration not open",{exact:true}).waitFor();
    assert.equal(await spectator.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    console.log("Multi-division wizard: four divisions, age selection, shared and per-division rules, two venue days, shared courts and signed-out publication verified.");
  }finally{await browser.close();}
}



