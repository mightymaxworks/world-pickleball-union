import {switchDivision} from "./division-switcher-helper.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyUniversalRosterBrowser({base,organiser,event,division}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const eq=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,eq),value:organiser.slice(eq+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByLabel("View",{exact:true}).selectOption("entries");
    await page.getByRole("button",{name:"Edit player list for "+division,exact:true}).click();
    await page.getByRole("button",{name:"Import Excel or CSV",exact:true}).waitFor();
    await page.getByRole("button",{name:"Add pair",exact:true}).click();
    const a=page.getByRole("group",{name:"Player 1",exact:true}),b=page.getByRole("group",{name:"Player 2",exact:true});
    await a.getByRole("button",{name:"Search WPU players",exact:true}).click();
    const search=a.getByLabel("Name or WPU Passport ID",{exact:true});
    assert.ok((await search.boundingBox()).height>=48);
    await search.fill("Searchable");
    await search.press("Enter");
    const searchResult=a.getByRole("button",{name:/^Searchable Practice WPU-/});await searchResult.waitFor();
    assert.ok((await searchResult.boundingBox()).height>=48);
    await searchResult.click();
    assert.equal(await a.getByLabel("Date of Birth",{exact:false}).count(),0);
    await b.getByLabel("First Name",{exact:true}).fill("Manual");
    await b.getByLabel("Last Name",{exact:true}).fill("Partner");
    await b.getByLabel("Gender",{exact:true}).selectOption("female");
    await page.getByRole("button",{name:"Save pair",exact:true}).click();
    await page.getByText("Searchable Practice / Manual Partner",{exact:true}).waitFor();
    const filter=page.getByLabel("Search participants",{exact:true});
    assert.ok((await filter.boundingBox()).height>=48);
    const filterWrites=[];const track=request=>{if(request.method()==="POST"&&new URL(request.url()).pathname.startsWith("/api/"))filterWrites.push(request.url());};page.on("request",track);
    await filter.fill("partner");
    await page.getByText("Searchable Practice / Manual Partner",{exact:true}).waitFor();
    await filter.fill("not-a-player");
    await page.getByText("No matching participants. Try a different name or Passport ID.",{exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Edit Searchable Practice / Manual Partner",exact:true}).count(),0);
    await page.getByRole("button",{name:"Clear search",exact:true}).click();
    await page.getByText("Searchable Practice / Manual Partner",{exact:true}).waitFor();
    assert.equal(await page.locator(".es-participant-avatars .es-player-avatar").count(),2);
    const edit=page.getByRole("button",{name:"Edit Searchable Practice / Manual Partner",exact:true});const editBox=await edit.boundingBox();assert.ok(editBox.height>=48&&editBox.width>=48,`Edit participant target: ${JSON.stringify(editBox)}`);
    const removeBox=await page.getByRole("button",{name:"Remove Searchable Practice / Manual Partner",exact:true}).boundingBox();assert.ok(removeBox.height>=48&&removeBox.width>=48,`Remove participant target: ${JSON.stringify(removeBox)}`);
    page.off("request",track);assert.deepEqual(filterWrites,[]);
    await page.getByRole("button",{name:"Edit Searchable Practice / Manual Partner",exact:true}).click();
    await a.getByText("Searchable Practice",{exact:true}).waitFor();
    assert.equal(await a.getByLabel("Date of Birth",{exact:false}).count(),0);
    await a.getByRole("button",{name:"Change player",exact:true}).click();
    await search.waitFor();
    await page.getByRole("button",{name:"Cancel edit",exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  }finally{await browser.close();}
}

export async function verifyExternalBrowser({base,organiser,title,csv}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const eq=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,eq),value:organiser.slice(eq+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio");
    await page.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByLabel("View",{exact:true}).selectOption("entries");
    await page.getByRole("button",{name:"Import external roster for External Singles",exact:true}).click();
    await page.getByRole("textbox",{name:"Roster CSV",exact:true}).fill(csv);
    await page.getByRole("button",{name:"Preview roster",exact:true}).click();
    await page.getByRole("heading",{name:"Review 4 players",exact:true}).waitFor();
    await page.getByRole("button",{name:"Confirm roster import",exact:true}).click();
    await page.getByText("4 players imported into External Singles.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Manage entries for External Singles",exact:true}).click();
    await page.getByText("Imported Lead 0",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Open live check-in",exact:true}).click();
    await page.getByRole("heading",{name:"Check in your players",exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Phone: typed CSV, reviewed four players, committed, and reached Live check-in.");
  }finally{await browser.close();}
}

export async function verifyOrganiserRosterBrowser({base,organiser,title,workbook}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const eq=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,eq),value:organiser.slice(eq+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio");
    await page.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByLabel("View",{exact:true}).selectOption("entries");
    await page.getByRole("button",{name:"Add player to External Men",exact:true}).click();
    await page.getByLabel("First Name",{exact:true}).fill("Mobile");
    await page.getByLabel("Last Name",{exact:true}).fill("Player");
    await page.getByLabel("Gender",{exact:true}).selectOption("male");
    await page.getByRole("button",{name:"Save player",exact:true}).click();
    await page.getByText("Player added.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Import external roster for External Men",exact:true}).click();
    for(const [title,suffix] of [["Excel","xlsx"],["CSV","csv"]]){
      const path=await page.getByRole("link",{name:"Download "+title+" template",exact:true}).getAttribute("href");
      assert.equal(path,"/templates/wpu-singles-roster."+suffix);
      const asset=await page.request.get(base+path);
      assert.equal(asset.status(),200);
    }
    await page.getByLabel("Upload Excel or CSV",{exact:true}).setInputFiles(workbook);
    await page.getByRole("textbox",{name:"Roster CSV",exact:true}).filter({visible:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('textarea')?.value?.includes("Excel"));
    await page.getByRole("button",{name:"Preview roster",exact:true}).click();
    await page.getByRole("heading",{name:"Review 1 player",exact:true}).waitFor();
    await page.getByRole("button",{name:"Confirm roster import",exact:true}).click();
    await page.getByText("1 player imported into External Men.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Manage entries for External Men",exact:true}).click();
    await page.getByRole("button",{name:"Edit player list",exact:true}).click();
    await page.getByRole("button",{name:"Edit Excel Player",exact:true}).click();
    await page.getByLabel("Last Name",{exact:true}).fill("Corrected");
    await page.getByRole("button",{name:"Save changes",exact:true}).click();
    await page.getByText("Excel Corrected",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Phone: added a player manually, imported Excel into the same roster and corrected a player.");
  }finally{await browser.close();}
}

export async function verifyClaimBrowser({base,cookie,token}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.goto(base+"/passport/claim#"+token);
    await page.getByRole("textbox",{name:"Private claim code"}).waitFor();
    await page.waitForFunction(()=>location.hash===""&&document.querySelector("input")?.value?.length===43);
    await page.getByRole("link",{name:/Create your Passport/}).click();
    await page.getByRole("heading",{name:"Create your account"}).waitFor();
    await page.getByRole("link",{name:/Back to result claim/}).click();
    await page.waitForURL(base+"/passport/claim");
    const eq=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,eq),value:cookie.slice(eq+1),secure:true,httpOnly:true}]);
    await page.reload();
    await page.getByRole("button",{name:"Review results"}).click();
    await page.getByRole("heading",{name:"Review before claiming"}).waitFor();
    await page.getByRole("button",{name:"Confirm and link to my Passport"}).click();
    await page.getByRole("heading",{name:"Results linked"}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Phone: private claim fragment survives the sign-in path without entering the URL query and opens the linked summary.");
  }finally{await browser.close();}
}

export async function verifyRankingBrowser({base,organiser,title,division}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const eq=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,eq),value:organiser.slice(eq+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio");
    await page.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await page.getByLabel("View",{exact:true}).selectOption("results");
    await switchDivision(page,{id:division});
    await page.getByLabel("View",{exact:true}).selectOption("draw");
    await page.getByRole("button",{name:"Pools",exact:true}).click();
    await page.getByText("Projected WPU points per player.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"View Pool A",exact:true}).click();
    await page.getByRole("dialog").getByText(/pts/).first().waitFor();
    await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("button",{name:"Knockout",exact:true}).click();
    await page.getByText("Projected WPU points per player.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Final",exact:true}).click();
    await page.getByText("Champion ·",{exact:false}).filter({visible:true}).waitFor();
    await page.getByText("Runner-up ·",{exact:false}).filter({visible:true}).waitFor();
    await page.getByRole("region",{name:"Final",exact:true}).getByRole("button",{name:"Correct score",exact:true}).click();
    await page.getByRole("dialog").getByText("Champion ·",{exact:false}).waitFor();
    await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    await page.getByLabel("View",{exact:true}).selectOption("results");
    await page.getByText("Private ranking preview",{exact:true}).click();
    await page.getByRole("heading",{name:"Current verified edition"}).waitFor();
    await page.getByRole("heading",{name:/Unpublished correction/}).waitFor();
    assert.ok(await page.getByText(/Pending Passport link/).count());
    assert.ok(await page.getByText(/Counts in preview best 10/).count());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Phone: Mixed Doubles Results shows a private verified/correction comparison with claimed and pending awards.");
  }finally{await browser.close();}
}

export async function verifyMixedEntriesBrowser({base,organiser,title,code}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const eq=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,eq),value:organiser.slice(eq+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio");
    await page.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByLabel("View",{exact:true}).selectOption("entries");
    await page.getByRole("button",{name:"Manage entries for Passport Entries",exact:true}).waitFor();
    await page.getByRole("button",{name:"Manage entries for Organiser Entries",exact:true}).click();
    await page.getByRole("button",{name:"Edit player list",exact:true}).click();
    await page.getByRole("button",{name:"Edit Existing Passport",exact:true}).click();
    await page.getByRole("textbox",{name:/Passport player ID/}).fill(code);
    await page.getByRole("button",{name:"Save changes",exact:true}).click();
    await page.getByText("Entry updated.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Phone: both entry methods visible on one event and a shared player explicitly linked.");
  }finally{await browser.close();}
}


export async function verifyImportedScheduleBrowser({base,organiser,event}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const eq=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,eq),value:organiser.slice(eq+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("button",{name:"Open court board",exact:true}).click();
    const board=page.getByRole("region",{name:"All division courts"});
    await board.getByRole("heading",{name:"Court board",exact:true}).waitFor();
    await board.getByText("More",{exact:true}).click();
    await board.getByRole("button",{name:"Venue setup",exact:true}).click();
    await page.getByRole("heading",{name:"Venue & courts",exact:true}).waitFor();
    await page.getByRole("button",{name:"Back to court board",exact:true}).click();
    await page.getByRole("region",{name:"All division courts"}).waitFor();
    await board.getByText("More",{exact:true}).click();
    await board.getByRole("button",{name:"Venue setup",exact:true}).click();
    assert.equal(await page.getByLabel("View",{exact:true}).inputValue(),"venue-setup");
    await page.getByLabel("View",{exact:true}).selectOption("courts");
    await board.getByRole("heading",{name:"Court board",exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Imported event phone: Overview opens the same court assignment and venue setup workspace.");
  }finally{await browser.close();}
}


export async function verifyManshiCourtBoard({base,organiser,event}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const open=async width=>{
      const page=await browser.newPage({viewport:{width,height:width===390?850:930},colorScheme:"dark"});
      page.setDefaultTimeout(15000);
      const [name,...value]=organiser.split("=");
      await page.context().addCookies([{url:"https://localhost",name,value:value.join("="),secure:true,httpOnly:true}]);
      await page.goto(base+"/event-studio?event="+event+"&step=live");
      await page.getByRole("button",{name:"Open court board",exact:true}).click();
      await page.getByRole("heading",{name:"14 matches need courts",exact:true}).waitFor();
      return page;
    };
    const desktop=await open(1440);
    const review=desktop.getByRole("button",{name:"Review suggested schedule",exact:true});
    await desktop.getByRole("article",{name:"Court 1",exact:true}).waitFor();
    await desktop.getByRole("article",{name:"Court 2",exact:true}).waitFor();
    await review.press("Enter");
    await desktop.getByRole("button",{name:"Save 14 bookings",exact:true}).waitFor();
    await desktop.keyboard.press("Escape");
    await desktop.getByRole("heading",{name:"14 matches need courts",exact:true}).waitFor();
    assert.equal(await desktop.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);

    const phone=await open(390);
    const court1=phone.getByRole("article",{name:"Court 1",exact:true});
    const court2=phone.getByRole("article",{name:"Court 2",exact:true});
    await court2.waitFor();
    const filter=phone.getByRole("combobox",{name:"Court",exact:true});
    await filter.selectOption({label:"Court 2"});
    assert.equal(await court1.isVisible(),false);
    await filter.selectOption({label:"Court 1"});
    assert.equal(await court2.isVisible(),false);
    await filter.selectOption("");
    await phone.getByRole("button",{name:"Review suggested schedule",exact:true}).click();
    await phone.getByRole("button",{name:"Save 14 bookings",exact:true}).click();
    await phone.getByRole("heading",{name:"14 matches scheduled",exact:true}).waitFor();
    assert.equal(await phone.locator(".manshi-board-match").count(),14);
    assert.equal(await phone.locator('.manshi-board-match[data-match-status="Scheduled"]').count(),14,"All planned bookings have an explicit scheduled state");
    const source=desktop.getByRole("article",{name:"Court 1",exact:true}).locator(".manshi-board-match").first();
    await source.waitFor();
    await source.dragTo(desktop.locator('[data-drop-court="court-2"]'));
    const drag=desktop.getByRole("dialog",{name:"Move match"});
    await drag.getByRole("region",{name:"Recommended move"}).getByText(/Court 2/).waitFor();
    await desktop.keyboard.press("Escape");
    const moveBooking=court1.getByRole("button",{name:/^Move /}).first();
    const moveGeometry=await moveBooking.evaluate(el=>({height:el.getBoundingClientRect().height,isBooking:el.classList.contains("manshi-board-match"),duplicate:el.classList.contains("manshi-board-match")&&[...el.parentElement.querySelectorAll("button")].some(other=>other!==el&&/^Move/.test(other.textContent.trim()))}));
    assert.ok(moveGeometry.height>=48,"Move control remains a comfortable tap target");
    assert.equal(moveGeometry.duplicate,false,"A directly movable booking must not repeat its Move action");
    await moveBooking.click();
    const single=phone.getByRole("dialog",{name:"Move match"});
    await single.getByRole("region",{name:"Recommended move"}).waitFor();
    await single.getByRole("button",{name:"Other times",exact:true}).waitFor();
    await single.getByRole("button",{name:"Confirm move",exact:true}).click();
    await phone.getByText("Court booking saved.",{exact:true}).waitFor();
    await phone.getByRole("button",{name:"Match day",exact:true}).click();
    await court1.getByRole("button",{name:"Running late?",exact:true}).click();
    await phone.getByRole("button",{name:"Preview delay",exact:true}).click();
    let delay=phone.getByRole("dialog",{name:"Court 1 is running late",exact:true});
    let reviewDelay=delay.getByRole("region",{name:"Matches that will move",exact:true});
    const alternative=delay.getByRole("button",{name:/^Review Court/}).first();
    const problem=delay.getByRole("alert");
    await reviewDelay.or(alternative).or(problem).first().waitFor();
    if(await alternative.count())await alternative.click();
    else if(await problem.count()){
      await delay.getByRole("button",{name:"Close",exact:true}).click();
      const last=await phone.locator(".manshi-board-slot:has(.manshi-board-match)").evaluateAll(slots=>slots.map(slot=>({
        court:slot.closest("article").getAttribute("aria-label"),
        time:slot.querySelector("time").textContent,
        label:slot.querySelector("button").textContent,
      })).sort((a,b)=>b.time.localeCompare(a.time))[0]);
      await filter.selectOption({label:last.court});
      await phone.getByRole("article",{name:last.court,exact:true}).locator(".manshi-board-match").filter({hasText:last.label}).click();
      await phone.getByRole("button",{name:"Delay from this match",exact:true}).click();
      delay=phone.getByRole("dialog",{name:last.court+" is running late",exact:true});
      reviewDelay=delay.getByRole("region",{name:"Matches that will move",exact:true});
      await delay.getByRole("button",{name:"Preview delay",exact:true}).click();
    }
    await reviewDelay.waitFor();
    await delay.getByRole("button",{name:/Apply (?:[0-9]+-minute delay|to live schedule)/}).click();
    await delay.waitFor({state:"hidden"});
    assert.match(await phone.getByRole("region",{name:"All division courts"}).getByRole("status").filter({hasText:/match(?:es)? moved/}).innerText(),/match(?:es)? moved/);
    assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }finally{await browser.close();}
}


