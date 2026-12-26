import {divisionSwitcher,selectedDivision,switchDivision} from "./division-switcher-helper.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const studioRoute="/event-studio";

export async function verifyManshiBrowser({base,organiser,title,expectAlternatives=false}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of expectAlternatives?[390]:[390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(12000);
      const split=organiser.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+studioRoute);
      await page.getByRole("button",{name:new RegExp(title)}).click();
      await page.getByRole("button",{name:"Event day",exact:true}).click();
      const navigate=(view,label)=>width===390?page.getByLabel("View",{exact:true}).selectOption(view):
        page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:new RegExp("^"+label)}).click();
      await navigate("courts","Courts");
      await page.getByRole("button",{name:"All divisions",exact:true}).click();
      const board=page.getByRole("region",{name:"All division courts"});
      const cards=board.getByRole("region",{name:"Court cards",exact:true});
      await cards.getByText("Men’s Singles",{exact:true}).first().waitFor();
      const cardCourtFilter=cards.getByRole("combobox",{name:"Court",exact:true});
      const multipleCourts=await cards.getByRole("article").count()>1;
      if(multipleCourts)await cardCourtFilter.selectOption({label:"Court 1"});
      await board.getByRole("button",{name:"Detailed timeline",exact:true}).click();
      const detailedCourtFilter=board.getByRole("combobox",{name:"Court",exact:true});
      if(multipleCourts){
        assert.equal(await detailedCourtFilter.evaluate(s=>s.selectedOptions[0].text),"Court 1");
        await detailedCourtFilter.selectOption("");
      }

      const court=board.getByRole("article",{name:"Court 1",exact:true});
      if(width===1440){
        const map=board.getByRole("region",{name:"Start times across courts"});
        const show=map.getByRole("button",{name:"Show schedule for Court 1",exact:true});
        await show.click();
        assert.equal(await board.getByRole("combobox",{name:"Court",exact:true}).evaluate(s=>s.selectedOptions[0].text),"Court 1");
        await show.click();
        await board.getByRole("combobox",{name:"Court",exact:true}).getByRole("option",{name:"All courts"}).waitFor({state:"attached"});
      }else assert.equal(await board.getByRole("region",{name:"Start times across courts"}).count(),0);
      await court.getByText(/^\d+ later matches$/).click();
      await court.getByText("Open Doubles",{exact:true}).first().waitFor();
      await court.getByRole("button",{name:"Running late?",exact:true}).click();
      const panel=page.getByRole("dialog",{name:"Running late?"});
      if(width===390){
        await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        const chinese=page.getByRole("dialog",{name:"比赛延误？",exact:true});
        await chinese.getByRole("button",{name:"5 分钟",exact:true}).waitFor();
        await chinese.getByRole("button",{name:"预览延误调整",exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
        await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
        await panel.getByRole("button",{name:"5 min",exact:true}).waitFor();
      }
      await panel.getByRole("button",{name:"5 min",exact:true}).click();
      await panel.getByRole("button",{name:"Preview delay",exact:true}).click();
      if(expectAlternatives){
        const fallback=panel.getByRole("region",{name:"Checked alternatives"});
        await fallback.getByRole("button",{name:/Review Court [23] at/}).click();
        const review=panel.getByRole("region",{name:"Matches that will move"});
        await review.getByText(/Nothing has changed yet/).waitFor();
        assert.ok(await review.getByText(/After.*Court [23]/).count());
        await panel.getByRole("button",{name:"Close",exact:true}).click();
        await page.context().close();
        continue;
      }
      await panel.getByRole("region",{name:"Matches that will move"}).waitFor();
      assert.ok(await panel.getByText(/Men’s Singles ·/).count());
      assert.ok(await panel.getByText(/Open Doubles ·/).count());
      if(width===1440){
        await panel.getByRole("button",{name:"Apply to live schedule",exact:true}).click();
        await board.getByRole("status").filter({hasText:/matches moved/}).waitFor();
        await panel.waitFor({state:"detached"});
      }else await panel.getByRole("button",{name:"Close",exact:true}).click();
      await board.getByRole("button",{name:"Open division",exact:true}).first().click();
      const switcher=divisionSwitcher(page);
      assert.equal(await switcher.getByRole("combobox").count(),0,"One division control is enough for two entries.");
      const singlesButton=switcher.getByRole("button",{name:"Men’s Singles",exact:true});
      await singlesButton.click();
      assert.equal(await singlesButton.getAttribute("aria-pressed"),"true");
      await navigate("entries","Players");
      await page.getByText("8 players are locked in this division.",{exact:true}).waitFor();
      const doublesButton=switcher.getByRole("button",{name:"Open Doubles",exact:true});
      await doublesButton.click();
      await page.getByText("8 pairs are locked in this division.",{exact:true}).waitFor();
      assert.equal(await doublesButton.getAttribute("aria-pressed"),"true");
      assert.equal(await selectedDivision(page),await doublesButton.getAttribute("data-division-id"));
      assert.ok((await doublesButton.boundingBox()).height>=44);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
      await page.context().close();
    }
    console.log(expectAlternatives?"Manshi conflict alternatives passed on phone without applying any move.":"Manshi organiser desk passed at phone and desktop sizes.");
  }finally{await browser.close();}
}

export async function verifyManshiScheduleBrowser({base,organiser,title,nextDay,court}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(12000);
      const split=organiser.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+studioRoute);
      await page.getByRole("button",{name:new RegExp(title)}).click();
      await page.getByRole("button",{name:"Event day",exact:true}).click();
      if(width===390)await page.getByLabel("View",{exact:true}).selectOption("courts");
      else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Courts/}).click();
      await page.getByRole("button",{name:"All divisions",exact:true}).click();
      const board=page.getByRole("region",{name:"All division courts"});
      await board.getByLabel("Event day").selectOption(nextDay);
      const cards=board.getByRole("region",{name:"Court cards",exact:true});
      await cards.getByRole("article",{name:"Centre Court"}).getByText("Men’s Singles",{exact:true}).waitFor();
      const hasCourtFilter=await cards.getByRole("combobox",{name:"Court",exact:true}).count()>0;
      if(hasCourtFilter)await cards.getByRole("combobox",{name:"Court",exact:true}).selectOption({label:"Centre Court"});
      const cardBooking=cards.getByRole("article",{name:"Centre Court"}).locator(".manshi-board-match").filter({hasText:"Men’s Singles"}).first();
      await cardBooking.click();
      const directDesk=page.getByRole("dialog",{name:/Enter score|Correct a score|Review reported score/});
      await directDesk.waitFor();
      await directDesk.getByRole("group",{name:"Match actions"}).getByRole("button",{name:"Score",exact:true}).waitFor();
      await directDesk.getByText("Match options",{exact:true}).click();
      await directDesk.getByRole("button",{name:"Copy match code",exact:true}).waitFor();
      assert.ok(await directDesk.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
      if(width===390){
        await page.setViewportSize({width:320,height:780});
        assert.ok(await directDesk.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
        await page.setViewportSize({width,height:900});
      }
      await page.keyboard.press("Escape");
      await directDesk.waitFor({state:"detached"});
      assert.equal(await board.getByLabel("Event day").inputValue(),nextDay);
      await board.getByRole("button",{name:"Detailed timeline",exact:true}).click();
      assert.equal(await board.getByLabel("Event day").inputValue(),nextDay);
      if(hasCourtFilter)assert.equal(await board.getByRole("combobox",{name:"Court",exact:true}).evaluate(s=>s.selectedOptions[0].text),"Centre Court");
      // Leaving Courts unmounts the shared board. Return to the same date, court and presentation.
      if(width===390){
        await page.getByLabel("View",{exact:true}).selectOption("home");
        await page.getByLabel("View",{exact:true}).selectOption("courts");
      }else{
        const navigation=page.getByRole("navigation",{name:"Tournament progress"});
        await navigation.getByRole("button",{name:/^Overview/}).click();
        await navigation.getByRole("button",{name:/^Courts/}).click();
      }
      await board.getByRole("button",{name:"Detailed timeline",exact:true}).waitFor();
      assert.equal(await board.getByRole("button",{name:"Detailed timeline",exact:true}).getAttribute("aria-pressed"),"true");
      assert.equal(await board.getByLabel("Event day").inputValue(),nextDay);
      if(hasCourtFilter)assert.equal(await board.getByRole("combobox",{name:"Court",exact:true}).evaluate(s=>s.selectedOptions[0].text),"Centre Court");
      const article=board.getByRole("article",{name:"Centre Court"});
      await article.getByText("Men’s Singles",{exact:true}).waitFor();
      const boardDate=await board.getByLabel("Event day").inputValue();
      const open=article.getByRole("button",{name:/^Manage /}).first();
      await open.click();
      const matchDesk=page.getByRole("dialog",{name:/Enter score|Correct a score|Review reported score/});
      await matchDesk.waitFor();
      if(width===390)assert.equal(await page.getByLabel("View",{exact:true}).inputValue(),"courts");
      await matchDesk.getByRole("button",{name:"Close",exact:true}).click();
      assert.equal(await board.getByLabel("Event day").inputValue(),boardDate,"Opening a match preserves the shared court board day");
      await article.getByText("Men’s Singles",{exact:true}).waitFor();
      await article.getByText(/^1 later match$/).click();
      await article.getByText("Open Doubles",{exact:true}).waitFor();
      await article.getByRole("button",{name:"Move match",exact:true}).first().click();
      const panel=page.getByRole("dialog",{name:"Move match"});
      assert.equal(await panel.getByLabel("Match day").inputValue(),nextDay);
      assert.equal(await panel.getByLabel("Venue court").inputValue(),court);
      await panel.getByLabel("Start time").fill("08:45");
      await panel.getByRole("button",{name:"Preview booking",exact:true}).click();
      await panel.getByRole("region",{name:"Review booking"}).getByText(/08:45 · Centre Court/).waitFor();
      if(width===1440){
        await panel.getByRole("button",{name:"Confirm booking",exact:true}).click();
        await board.getByText("Booking saved to the shared schedule.",{exact:true}).waitFor();
        await article.getByText("08:45",{exact:true}).waitFor();
      }else await panel.getByRole("button",{name:"Close",exact:true}).click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
      await page.context().close();
    }
    console.log("Shared multi-day schedule and stable court selection passed on phone and desktop.");
  }finally{await browser.close();}
}

export async function verifyWholeEventPreview({base,organiser,title}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(12000);
      const split=organiser.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      const unexpectedWrites=[];
      await page.route("**/api/**",route=>{
        if(route.request().method()!=="POST")return route.continue();
        unexpectedWrites.push(route.request().url());
        return route.abort();
      });
      await page.goto(base+studioRoute);
      await page.getByRole("button",{name:new RegExp(title)}).click();
      if(width===390)await page.getByLabel("View",{exact:true}).selectOption("courts");
      else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Courts/}).click();
      assert.equal(await page.getByRole("button",{name:"Generate schedule",exact:true}).count(),0);
      const plans=page.locator("details.es-schedule-scenario").filter({hasText:/Schedule plans ·/});
      await plans.locator("summary").click();
      await plans.locator("select").selectOption("two-day-qa");
      await page.getByLabel("Minutes per match",{exact:true}).fill("12");
      await page.getByLabel("Rest between matches (minutes)",{exact:true}).fill("7");
      assert.equal(await page.getByRole("button",{name:"Preview schedule",exact:true}).count(),1);
      await page.getByRole("button",{name:"Preview schedule",exact:true}).click();
      const preview=page.getByRole("region",{name:"Schedule preview",exact:true});
      await preview.waitFor();
      assert.equal(await page.getByRole("button",{name:"Start rehearsal",exact:true}).isVisible(),false);
      await preview.getByText(/30 of 30 court slots placed across 2 divisions and 2 days/).waitFor();
      await preview.getByText(/6 provisional knockout slots/).waitFor();
      await preview.getByText("Timing used",{exact:true}).click();
      await preview.getByText("Men’s Singles · 12 min per match · 7 min minimum rest",{exact:true}).waitFor();
      await preview.getByText("Open Doubles · 12 min per match · 7 min minimum rest",{exact:true}).waitFor();
      await preview.getByText("Club clinic",{exact:true}).waitFor();
      // Switch in-place: the preview remains a rehearsal, with the same 30 slots,
      // two divisions and the same real court names on both phone and desktop.
      await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
      const zhPreview=page.getByRole("region",{name:"赛程预览",exact:true});
      await zhPreview.getByText(/已安排 30\/30 场次，涵盖 2 个组别、2 天/).waitFor();
      await zhPreview.getByText("私密预览 · 不影响正式比赛",{exact:true}).waitFor();
      await zhPreview.getByText("Men’s Singles · 12 分钟/场 · 最少休息 7 分钟",{exact:true}).waitFor();
      assert.equal(await zhPreview.getByLabel("场地显示范围").inputValue(),"all");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
      await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
      await preview.getByText(/30 of 30 court slots/).waitFor();
      assert.equal(await preview.getByLabel("Court scope").inputValue(),"all");
      await preview.getByRole("combobox",{name:/^Day/}).selectOption("1");
      const timeline=preview.getByRole("region",{name:"Court timeline"});
      await timeline.waitFor();
      const rounds=timeline.locator("details > summary").filter({hasText:/later match/});
      for(const summary of await rounds.all())if(await summary.isVisible())await summary.click();
      assert.ok(await timeline.getByText("Open Doubles · Provisional knockout",{exact:true}).count());
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
      await page.getByText("Adjust settings",{exact:true}).click();
      await page.getByRole("button",{name:"Change inputs and rerun",exact:true}).click();
      assert.equal(await page.getByLabel(/Saved schedule/).inputValue(),"two-day-qa");
      if(width===390){
        await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        await page.getByRole("heading",{name:"设置演练",exact:true}).waitFor();
        await page.getByRole("button",{name:"开始演练",exact:true}).waitFor();
        await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
      }
      await page.getByRole("checkbox",{name:/Stress-test fictional players/}).check();
      await page.getByRole("button",{name:"Start rehearsal",exact:true}).click();
      await preview.getByText(/30 of 30 court slots placed/).waitFor();
      const workspaceView=(value,label)=>width===390?page.getByLabel("View",{exact:true}).selectOption(value):
        page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:new RegExp("^"+label)}).click();
      await workspaceView("draw","Draw");
      await page.getByRole("navigation",{name:"Pool draw builder views"}).getByRole("button",{name:"Knockout",exact:true}).click();
      const bracket=page.getByRole("region",{name:"Knockout ladder"});
      const card=bracket.locator(".es-ladder-match:not([data-bye])").first();
      await card.getByText("Proposed start",{exact:true}).waitFor();
      assert.ok(await card.locator("time").first().getAttribute("datetime"));
      await card.getByText("Not recorded",{exact:true}).waitFor();
      await workspaceView("courts","Courts");
      await page.getByRole("button",{name:"Edit court hours or timing",exact:true}).click();
      await page.getByRole("button",{name:"Preview schedule",exact:true}).waitFor();
      await page.waitForURL(url=>url.searchParams.get("view")==="courts"&&!!url.searchParams.get("event"));
      await page.reload();
      await page.getByRole("button",{name:"Preview schedule",exact:true}).waitFor();
      assert.equal(await page.getByLabel("Minutes per match",{exact:true}).inputValue(),"12");
      assert.equal(await page.getByLabel("Rest between matches (minutes)",{exact:true}).inputValue(),"7");
      // Explicit lobby reopening still restores the saved local position.
      await page.goto(base+studioRoute);
      await page.getByRole("button",{name:new RegExp(title)}).click();
      assert.equal(await page.getByLabel("Minutes per match",{exact:true}).inputValue(),"12");
      assert.equal(await page.getByLabel("Rest between matches (minutes)",{exact:true}).inputValue(),"7");
      await page.getByRole("button",{name:"Rehearse",exact:true}).click();
      await page.getByRole("button",{name:"Start rehearsal",exact:true}).waitFor();
      assert.equal(await page.getByLabel(/Saved schedule/).inputValue(),"two-day-qa");
      await page.getByText("Match length and rest time",{exact:true}).click();
      assert.equal(await page.getByLabel(/Minutes per match if not set/).inputValue(),"12");
      assert.equal(await page.getByLabel(/Minimum rest in minutes/).inputValue(),"7");
      assert.ok(await page.getByRole("checkbox",{name:/Stress-test fictional players/}).isChecked());
      assert.deepEqual(unexpectedWrites,[]);
      await page.context().close();
    }
    console.log("Private 12-minute match and 7-minute rest preview passed on phone and desktop without writes.");
  }finally{await browser.close();}
}

export async function verifyKnockoutTiming({base,organiser,title,match,timezone}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:900},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(12000);
    const split=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+studioRoute);
    await page.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await page.getByLabel("View",{exact:true}).selectOption("draw");
    await switchDivision(page,{label:"Men’s Singles"});
    const nav=page.getByRole("navigation",{name:"Draw stage"});
    await nav.getByRole("button",{name:"Knockout",exact:true}).click();
    const ladder=page.getByRole("region",{name:"Knockout ladder"});
    const opener=ladder.locator(".es-ladder-match").filter({has:page.getByText("Match 1",{exact:true})});
    const times=opener.locator("time");
    await times.first().waitFor();
    assert.equal(await times.nth(0).getAttribute("datetime"),match.date+"T"+match.time);
    assert.equal(await times.nth(1).getAttribute("datetime"),match.startedAt);
    const expected=new Intl.DateTimeFormat("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:timezone}).format(new Date(match.startedAt));
    // Node and Chromium may resolve different CLDR punctuation for en-GB.
    const words=value=>value.replace(/,/g,"").replace(/\s+/g," ").trim();
    assert.equal(words(await times.nth(1).textContent()),words(expected),"Recorded ladder time in "+timezone);
    await opener.getByText(match.court,{exact:true}).waitFor();
    const next=ladder.locator(".es-ladder-match").filter({has:page.getByText("Match 2",{exact:true})});
    await next.getByText("Not recorded",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Live knockout ladder shows planned date and time, court and recorded start on mobile.");
  }finally{await browser.close();}
}

export async function verifyEventCourtHandoff({base,organiser,title,moves}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:900},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(12000);
    const split=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+studioRoute);
    await page.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await page.getByLabel("View",{exact:true}).selectOption("courts");
    await page.getByRole("button",{name:"All divisions",exact:true}).click();
    await page.getByRole("button",{name:"Rehearse across divisions",exact:true}).click();
    const panel=page.getByRole("dialog",{name:"Rehearse the live schedule"});
    await panel.waitFor();
    await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
    const chinese=page.getByRole("dialog",{name:"演练正式赛程",exact:true});
    await chinese.getByLabel("要移动或安排的比赛").waitFor();
    await chinese.getByRole("button",{name:"在正式赛程中审核更改",exact:true}).waitFor();
    await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
    for(const move of moves){
      await panel.getByLabel("Match to move or assign").selectOption(move.id);
      await panel.getByLabel("Booking day").selectOption(move.date);
      await panel.getByLabel("Court",{exact:true}).selectOption(move.courtId);
      await panel.getByLabel("New start time").fill(move.time);
      await panel.getByRole("button",{name:"Save in rehearsal",exact:true}).click();
    }
    await panel.getByRole("button",{name:"Review changes in Live",exact:true}).click();
    const confirmation=page.getByRole("dialog",{name:"Review changes in Live"});
    await confirmation.getByRole("button",{name:"Apply to Live (2)",exact:true}).waitFor();
    await confirmation.getByText(/Men’s Singles ·/).waitFor();
    await confirmation.getByText(/Open Doubles ·/).waitFor();
    assert.equal(await confirmation.getByText(/^Before ·/).count(),2);
    assert.equal(await confirmation.getByText(/^After ·/).count(),2);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("The private two-division schedule and single Live review work on mobile.");
  }finally{await browser.close();}
}

export async function verifyManshiCloseout({base,organiser,title,slug,division,scoreReview}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
      page.setDefaultTimeout(12000);
      const split=organiser.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+studioRoute);
      await page.getByRole("button",{name:new RegExp(title)}).click();
      await page.getByRole("button",{name:"Event day",exact:true}).click();
      if(width===390)await page.getByLabel("View",{exact:true}).selectOption("results");
      else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Results/}).click();
      await switchDivision(page,{label:"Men’s Singles"});
      const eventCloseout=page.getByRole("region",{name:"Event closeout",exact:true});
      if(width===390){
        await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        const zhCloseout=page.getByRole("region",{name:"赛事结项",exact:true});
        await zhCloseout.getByRole("button",{name:"审核签核",exact:true}).waitFor();
        await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
        await eventCloseout.getByText("Needs review",{exact:true}).waitFor();
        await eventCloseout.getByRole("button",{name:"Review sign-off",exact:true}).click();
        assert.equal(await eventCloseout.getByRole("button",{name:"Sign off event",exact:true}).isEnabled(),false);
        await eventCloseout.getByRole("checkbox",{name:/checked the verified results/}).check();
        await eventCloseout.getByRole("button",{name:"Sign off event",exact:true}).click();
      }
      await eventCloseout.getByText("Event signed off",{exact:true}).waitFor();
      await eventCloseout.getByText("Sign-off receipt · 2",{exact:true}).click();
      await eventCloseout.getByText(/Men’s Singles · Verified revision/).waitFor();
      const podium=page.getByRole("region",{name:"Final placings",exact:true});
      await podium.waitFor();
      const portraits=podium.locator(".wp-podium-player-label img");
      assert.ok(await portraits.count()>=2);
      await portraits.first().scrollIntoViewIfNeeded();
      await portraits.first().evaluate(img=>img.decode());
      assert.ok((await portraits.first().boundingBox()).width>=56,"Podium portraits are larger than compact row avatars.");
      const publicPage=await browser.newPage({viewport:{width,height:900}});
      try{
        await publicPage.goto(base+"/events/"+slug+"/results/"+division);
        const publicPodium=publicPage.getByRole("region",{name:"Final placings",exact:true});
        const publicPortraits=publicPodium.locator(".wp-podium-player-label img");
        await publicPortraits.first().scrollIntoViewIfNeeded();
        await publicPortraits.first().evaluate(img=>img.decode());
        assert.ok(await publicPortraits.count()>=2);
        assert.ok((await publicPortraits.first().boundingBox()).width>=56);
        assert.equal(await publicPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        assert.equal(await publicPodium.locator('img[src^="/player-photos/"]').count(),0,"Public fallback must not disclose a private photo.");
        assert.equal(await publicPage.getByText(scoreReview.reason,{exact:true}).count(),0,"Review reason must remain private.");
      }finally{await publicPage.close();}
      await page.getByText("Recent corrections",{exact:true}).click();
      await page.getByText("Verified final score slip",{exact:false}).waitFor();
      await page.getByText("Recorded before latest publication",{exact:false}).first().waitFor();
      const closeout=page.getByRole("region",{name:"Division closeout"});
      for(const [name,extension] of [["Download verified matches (CSV)","csv"],["Download organiser audit (JSON)","json"]]){
        const link=closeout.getByRole("link",{name,exact:true});
        const pending=page.waitForEvent("download");
        await link.click();
        const download=await pending;
        assert.equal(await download.failure(),null);
        assert.ok(download.suggestedFilename().endsWith("."+extension));
      }
      const reviewList=page.getByRole("region",{name:"Score review requests"});
      const originalReview=reviewList.getByRole("listitem").filter({hasText:scoreReview.reason});
      await originalReview.getByText("Receipt "+scoreReview.id.slice(0,8).toUpperCase(),{exact:false}).waitFor();
      if(width===390){
        // Test the complete bilingual score correction surface on this isolated
        // fictional fixture; close without saving before the existing English journey.
        await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        const zhReview=page.getByRole("region",{name:"比分审核请求",exact:true}).getByRole("listitem").filter({hasText:scoreReview.reason});
        await zhReview.getByRole("button",{name:"打开比赛",exact:true}).click();
        const zhDesk=page.getByRole("dialog",{name:"更正比分",exact:true});
        await zhDesk.getByRole("group",{name:"第 1 局",exact:true}).waitFor();
        await zhDesk.getByLabel("更正原因",{exact:true}).waitFor();
        await zhDesk.getByRole("button",{name:"保存更正",exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        await zhDesk.getByRole("button",{name:"关闭",exact:true}).click();
        await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
      }
      await originalReview.getByRole("button",{name:"Open match",exact:true}).click();
      const desk=page.getByRole("dialog",{name:"Correct a score"});
      await desk.getByRole("region",{name:"Recorded score review request"}).filter({hasText:scoreReview.reason}).waitFor();
      const game=desk.getByRole("group",{name:"Game 1",exact:true});
      await game.getByRole("spinbutton").nth(0).fill(String(scoreReview.proposed.a));
      await game.getByRole("spinbutton").nth(1).fill(String(scoreReview.proposed.b));
      await desk.getByLabel("Correction reason").fill("Phone QA review request");
      const submitReview=desk.getByRole("button",{name:"Request official review"});
      await submitReview.waitFor();
      assert.equal(await desk.getByRole("button",{name:"Save correction"}).isEnabled(),false);
      assert.ok((await submitReview.boundingBox()).height>=44);
      if(width===390){
        await page.setViewportSize({width:320,height:780});
        assert.ok(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
        await page.setViewportSize({width,height:900});
        await submitReview.click();
        const summary=page.getByRole("dialog",{name:"Match result"});
        await summary.getByRole("region",{name:"Recorded score review request"}).filter({hasText:"Phone QA review request"}).waitFor();
        await summary.getByRole("button",{name:"Close",exact:true}).click();
        await reviewList.getByText("Phone QA review request",{exact:false}).waitFor();
      }else{
        await desk.getByRole("region",{name:"Recorded score review request"}).filter({hasText:"Phone QA review request"}).waitFor();
        await desk.getByRole("button",{name:"Close",exact:true}).click();
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
      await page.close();
    }
    console.log("Event closeout, score review request and the second receipt passed on phone and desktop, alongside the division downloads.");
  }finally{await browser.close();}
}

export async function verifyGuidedWorkspace({base,organiser,title,unsupportedTitle}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(12000);
      const split=organiser.indexOf("=");
      const oldLink=width===390?"?workspace=classic":"?workspace=guided";
      await page.goto(base+studioRoute+oldLink);
      await page.waitForURL(base+studioRoute);
      const returnLink=page.getByRole("link",{name:"Sign in to WPU"});
      assert.equal(await returnLink.getAttribute("href"),"/join?mode=login&from=event-studio");
      await returnLink.click();
      const back=page.getByRole("link",{name:/Back to Event Studio/});
      assert.equal(await back.getAttribute("href"),studioRoute);
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+studioRoute+oldLink);
      await page.waitForURL(base+studioRoute);
      await page.getByRole("heading",{name:"Your events",exact:true}).waitFor();
      assert.equal(await page.getByRole("link",{name:/classic workspace|try the new workspace/i}).count(),0);
      await page.getByRole("button",{name:new RegExp(title)}).click();
      const header=page.locator("[data-guided] .es-connected-head");
      const nav=page.locator("[data-guided] .es-connected-nav");
      // The unified WPU workspace uses the shared navy/lime brand, not the
      // retired guided-preview palette.
      assert.equal(await header.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(11, 42, 102)");
      assert.equal(await nav.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(11, 42, 102)");
      const activeTab=nav.locator('button[aria-current="page"]');
      assert.equal(await activeTab.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(29, 61, 117)");
      assert.equal(await activeTab.evaluate(el=>getComputedStyle(el).color),"rgb(255, 255, 255)");
      if(width===390)assert.equal(await nav.getByRole("combobox",{name:"View",exact:true}).isVisible(),true);
      else assert.equal(await activeTab.isVisible(),true);
      const guide=page.locator(".es-connected-guide");
      const writes=[];
      page.on("request",r=>{if(r.method()==="POST")writes.push(r.url());});
      const navCount=await page.evaluate(()=>performance.getEntriesByType("navigation").length);
      await guide.getByRole("button",{name:"Open Players",exact:true}).click();
      await page.getByRole("heading",{name:"Players",exact:true}).waitFor();
      // Players now has its own entry guidance instead of the generic guide.
      // Continue through the same visible controls an organiser uses.
      if(width===390){
        const view=nav.getByRole("combobox",{name:"View",exact:true});
        assert.equal(await view.inputValue(),"entries");
        await view.selectOption("draw");
      }else{
        await nav.getByRole("button",{name:/^Draw/}).click();
      }
      await guide.getByRole("heading",{name:"Review the draw format",exact:true}).waitFor();
      await guide.getByRole("button",{name:"Plan court time",exact:true}).click();
      await guide.getByRole("heading",{name:"Set court and rest times"}).waitFor();
      await page.getByRole("button",{name:"Event day",exact:true}).click();
      await guide.getByRole("heading",{name:"Run the live courts"}).waitFor();
      assert.equal(await page.evaluate(()=>performance.getEntriesByType("navigation").length),navCount);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(writes,[]);
      if(unsupportedTitle){
        await page.goto(base+studioRoute);
        await page.getByRole("button",{name:new RegExp(unsupportedTitle)}).click();
        const readiness=page.getByRole("list",{name:"Division readiness"});
        await readiness.getByText(/Double elimination can be rehearsed/).waitFor();
        await readiness.getByRole("button",{name:"Review division setup"}).click();
        await page.getByRole("heading",{name:"Divisions",exact:true}).waitFor();
        assert.equal(await page.getByRole("combobox",{name:"Format",exact:true}).inputValue(),"double-elimination");
      }
      await page.context().close();
    }
    console.log("Guided Event Studio: phone and desktop moved through Players, Draw, Courts and Live without document navigation or writes.");
  }finally{await browser.close();}
}

export async function verifyGuidedLaunch({base,organiser,title}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:900}});
    page.setDefaultTimeout(15000);
    const split=organiser.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+studioRoute);
    await page.getByRole("button",{name:new RegExp(title)}).click();
    const mode=name=>page.getByRole("button",{name,exact:true});
    await mode("Rehearse").click();
    await page.getByLabel("View",{exact:true}).selectOption("draw");
    const setup=page.getByRole("button",{name:"Set up rehearsal",exact:true});
    await setup.waitFor();
    assert.equal(await setup.isEnabled(),true);
    assert.equal(await page.getByRole("button",{name:"Open practice draw",exact:true}).count(),0,"Setup must not show disabled task buttons");
    assert.equal(await page.getByRole("button",{name:"Try team event rehearsal",exact:true}).count(),0);
    await setup.click();
    assert.equal(await page.evaluate(()=>document.activeElement?.id),"es-rehearsal-setup");
    await page.getByText(/You’ll go straight there after setup/).filter({hasText:"Draw"}).waitFor();
    await page.getByRole("button",{name:"Start rehearsal",exact:true}).click();
    const checklist=page.getByRole("region",{name:"Rehearsal checklist"});
    await checklist.getByRole("button",{name:"Confirm draw review",exact:true}).click();
    await checklist.getByText("1 of 3 complete",{exact:true}).waitFor();
    await page.waitForURL(url=>url.searchParams.get("step")==="rehearse"&&url.searchParams.get("view")==="draw"&&!!url.searchParams.get("event"));
    await page.reload();
    await page.getByRole("button",{name:"Event day",exact:true}).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("view"),"draw");
    await mode("Event day").click();
    await page.getByLabel("View",{exact:true}).selectOption("home");
    await page.getByText("Court scoring locked",{exact:true}).waitFor();
    const status=page.getByRole("button",{name:"Court scoring locked",exact:true});
    await status.click();
    const liveReadiness=page.getByRole("region",{name:"Live launch readiness",exact:true});
    await liveReadiness.waitFor();
    // The readiness status can settle on the next rendering frame; verify real focus,
    // not merely a mounted region, and repeat via keyboard activation.
    await page.waitForFunction(()=>document.activeElement===document.querySelector('[aria-label="Live launch readiness"]'),null,{timeout:2000});
    assert.equal(await liveReadiness.evaluate(el=>document.activeElement===el),true);
    await status.focus();
    await status.press("Enter");
    await page.waitForFunction(()=>document.activeElement===document.querySelector('[aria-label="Live launch readiness"]'),null,{timeout:2000});
    assert.equal(await liveReadiness.evaluate(el=>document.activeElement===el),true);
    const publication=page.getByRole("button",{name:/^Page (private|published)/});
    await publication.click();
    await page.getByRole("heading",{name:"Public event page",exact:true}).waitFor();
    await page.getByRole("button",{name:"Close review",exact:true}).click();
    await status.waitFor();
    await status.click();
    await page.getByRole("button",{name:"Continue rehearsal",exact:true}).click();
    await page.getByText(/You’ll go straight there after setup/).filter({hasText:"Courts"}).waitFor();
    await page.getByRole("button",{name:"Start rehearsal",exact:true}).click();
    await checklist.getByRole("button",{name:"Confirm court review",exact:true}).click();
    await checklist.getByText("2 of 3 complete",{exact:true}).waitFor();
    await checklist.getByRole("button",{name:"Open a practice match",exact:true}).click();
    const score=page.getByRole("dialog",{name:"Enter score"});
    const inputs=score.getByRole("spinbutton");
    await inputs.nth(0).fill("11");await inputs.nth(1).fill("6");
    await score.getByRole("button",{name:"Save score",exact:true}).click();
    await checklist.getByText(/won · 11–6/).waitFor();
    await checklist.getByRole("button",{name:"Confirm practice score",exact:true}).click();
    await checklist.getByText("3 of 3 complete",{exact:true}).waitFor();
    await checklist.getByRole("button",{name:"Open Live readiness",exact:true}).click();
    await page.getByRole("button",{name:"Review Go Live",exact:true}).click();
    const review=page.getByRole("dialog",{name:"Go Live review"});
    assert.equal(await review.getByRole("button",{name:"Go Live",exact:true}).isEnabled(),false);
    await review.getByRole("checkbox").check();
    await review.getByRole("button",{name:"Go Live",exact:true}).click();
    await page.getByText("Court scoring enabled",{exact:true}).waitFor();
    assert.equal(await page.getByText("Court scoring locked",{exact:true}).count(),0);
    await page.getByRole("button",{name:"Court scoring enabled",exact:true}).click();
    const matchesHeading=page.locator("#es-result-desk-heading");
    await matchesHeading.waitFor();
    assert.equal(await matchesHeading.evaluate(el=>document.activeElement===el),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    console.log("Mobile checklist: draw, courts, manual score, persisted progress and explicit Go Live confirmed.");
  }finally{await browser.close();}
}


export async function verifyAttentionBrowser({base,organiser,event,matchCode,taskLabel="Review reported score",panelLabel="Review reported score"}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(15000);
      const split=organiser.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+studioRoute+"?event="+event+"&step=live");
      const attention=page.getByRole("region",{name:"Event attention",exact:true});
      const task=attention.getByRole("listitem").filter({has:page.getByText(matchCode,{exact:true})}).getByRole("button",{name:taskLabel,exact:true});
      await task.waitFor();
      const box=await task.boundingBox();
      assert.ok(box&&box.width>=48&&box.height>=48,"Event attention touch target");
      await task.click();
      const panel=page.getByRole("dialog",{name:panelLabel,exact:true});
      await panel.waitFor();
      await panel.getByRole("group",{name:"Match players",exact:true}).waitFor();
      await panel.getByRole("button",{name:"Close",exact:true}).click();
      await panel.waitFor({state:"hidden"});
      const writes=[],issues=[];
      page.on("request",r=>{if(r.method()==="POST"&&r.url().includes("/api/event-studio/"))writes.push(r.url());});
      page.on("pageerror",e=>issues.push(e.message));
      await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
      const translated=page.getByRole("region",{name:"赛事待办",exact:true});
      const actions={"Review reported score":"审核已上报比分","Review overlapping court bookings":"检查球场预约冲突"};
      await translated.getByRole("listitem").filter({has:page.getByText(matchCode,{exact:true})}).getByRole("button",{name:actions[taskLabel],exact:true}).waitFor();
      assert.doesNotMatch(await translated.innerText(),/Event attention|Needs attention|Preview one fix|Review reported score|Review overlapping court bookings/);
      assert.ok(await translated.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Mandarin attention queue must fit");
      await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
      await task.waitFor();
      assert.deepEqual(writes,[],"Switching language is presentation only");
      assert.deepEqual(issues,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"No page overflow");
      await page.close();
    }
    console.log("Event attention opened the exact "+panelLabel+" panel on phone and desktop without mutating results.");
  }finally{await browser.close();}
}




