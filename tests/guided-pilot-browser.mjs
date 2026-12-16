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
      ["singles","mens-singles","womens-singles","doubles","mens-doubles","womens-doubles","mixed","team"]);
    assert.equal(await page.getByLabel("First division").inputValue(),"singles");
    assert.deepEqual(await page.getByLabel("Draw format").locator("option").evaluateAll(options=>options.map(o=>o.value)),["round-robin","pools","single-elimination","double-elimination"]);
    await page.getByLabel("Tournament name").fill("Phone organiser pilot");
    await page.getByLabel("Date",{exact:true}).fill(new Date(Date.now()+6*86400000).toISOString().slice(0,10));
    await page.getByLabel("Venue",{exact:true}).fill("Fictional Phone Courts");
    await page.getByLabel("First division").selectOption("womens-singles");
    await page.getByRole("button",{name:"Create private draft"}).click();
    await page.getByRole("region",{name:"Tournament guide"}).getByRole("button",{name:"Set up venue courts"}).click();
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
    await matches.getByLabel("Find a player").fill("test entrant");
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
    assert.equal(await matches.getByLabel("Find a player").inputValue(),"test entrant");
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
    if(stage==="series"){
      await page.getByLabel("View",{exact:true}).selectOption("draw");
      await page.getByText("Match scoring rules",{exact:true}).click();
      await page.getByRole("button",{name:"Apply setup rules to upcoming matches"}).click();
      await page.getByRole("status").filter({hasText:"Tournament changes saved."}).waitFor();
      await page.getByLabel("View",{exact:true}).selectOption("home");
    }
    const matches=page.getByRole("region",{name:"Matches",exact:true});
    const standings=page.locator("#es-score-standings");
    await matches.waitFor();
    if(stage==="exception")await standings.waitFor();
    await matches.getByLabel("Find a player").fill("test entrant");
    await matches.getByRole("button",{name:"Record result",exact:true}).first().click();
    const editor=page.getByRole("dialog",{name:"Enter score"});
    const fill=async(game,a,b)=>{
      const inputs=editor.getByRole("spinbutton",{name:new RegExp("^Game "+game+" score for ")});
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
      await editor.getByRole("button",{name:"Save score as played"}).click();
    }else{
      await editor.getByText("Best of three · Rally to 15 · win by 2",{exact:true}).waitFor();
      await fill(1,15,8);
      await editor.getByRole("button",{name:"Add game 2",exact:true}).click();
      await fill(2,12,15);
      await editor.getByText("Games won 1–1",{exact:true}).waitFor();
      await editor.getByRole("button",{name:"Add game 3",exact:true}).click();
      await editor.getByRole("button",{name:"Remove last game"}).click();
      await editor.getByRole("button",{name:"Add game 3",exact:true}).click();
      await fill(3,15,9);
      await editor.getByRole("button",{name:"Save score",exact:true}).click();
    }
    await editor.waitFor({state:"hidden"});
    if(stage==="series")await page.getByRole("group",{name:"Match desk view"}).getByRole("button",{name:"Standings"}).click();
    await standings.getByText("1 of 1 matches scored",{exact:false}).waitFor();
    await standings.getByText(stage==="exception"?"21–5":"42–32",{exact:true}).waitFor();
    if(stage==="series")await page.getByRole("group",{name:"Match desk view"}).getByRole("button",{name:"Matches"}).click();
    assert.equal(await matches.getByLabel("Find a player").inputValue(),"test entrant");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }finally{await browser.close();}
}
