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
