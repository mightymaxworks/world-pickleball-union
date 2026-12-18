import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyHarbourStudio({cookie,base,event,team,singles,doubles,first,teams}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    page.setDefaultTimeout(14000);
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("button",{name:"Open team desk",exact:true}).click();
    const division=page.getByRole("combobox",{name:"Division",exact:true});
    await page.getByRole("region",{name:"Team event setup"}).waitFor();
    assert.equal(await division.count(),1);
    assert.equal(await division.inputValue(),team.id);
    assert.equal(await page.getByText("Team divisions aren’t available in the Live desk yet.",{exact:true}).count(),0);
    const view=page.getByLabel("View",{exact:true});
    await view.selectOption("entries");
    await page.getByRole("region",{name:"Teams and check-in"}).waitFor();
    const switcher=page.getByRole("region",{name:"Switch division",exact:true});
    const quick=switcher.getByRole("group",{name:"Quick division switch"});
    const doublesButton=quick.getByRole("button",{name:doubles.name,exact:true});
    const teamButton=quick.getByRole("button",{name:team.name,exact:true});
    assert.ok((await doublesButton.boundingBox()).height>=44,"Touch target is at least 44px");
    await doublesButton.click();
    await page.getByRole("region",{name:"Teams and check-in"}).waitFor({state:"detached"});
    assert.equal(await division.inputValue(),doubles.id);
    assert.equal(await doublesButton.getAttribute("aria-pressed"),"true");
    assert.equal(await view.inputValue(),"entries");
    await teamButton.click();
    assert.equal(await division.inputValue(),team.id);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await view.selectOption("home");
    const teamDesk=page.getByRole("region",{name:"Private team tournament desk"});
    await teamDesk.getByRole("button",{name:"Open "+teams.join(" vs "),exact:true}).click();
    await teamDesk.getByRole("heading",{name:teams.join(" vs "),exact:true}).waitFor();
    assert.equal(await view.inputValue(),"home","The organiser can open a team tie without leaving Overview");
    assert.ok(await teamDesk.getByRole("button",{name:"Start match",exact:true}).count()>0);
    await teamDesk.getByRole("button",{name:"Back to team ties",exact:true}).click();
    await view.selectOption("draw");
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    assert.equal(await division.inputValue(),team.id);
    await division.selectOption(singles.id);
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor({state:"detached"});
    await view.selectOption("courts");
    await division.waitFor({state:"detached"});
    await switcher.waitFor({state:"detached"});
    const timeline=page.getByRole("region",{name:"All division courts",exact:true});
    const court=timeline.getByRole("combobox",{name:"Court",exact:true});
    await court.selectOption("Court "+first.court);
    const cards=timeline.getByRole("region",{name:"Court cards",exact:true});
    await cards.waitFor();
    const cardLane=cards.getByRole("article",{name:"Court "+first.court,exact:true});
    const booking=cardLane.locator('.manshi-board-match[data-match-state="Upcoming"]').filter({hasText:team.name}).first();
    await booking.click();
    const cardDetails=page.getByRole("dialog",{name:"Match details",exact:true});
    for(const name of teams)assert.ok((await cardDetails.innerText()).includes(name));
    await cardDetails.getByRole("button",{name:"Delay team match",exact:true}).waitFor();
    assert.equal(await cards.getByRole("button",{name:/Review (whole event|suggested schedule)/}).count(),0,"Historical Harbour does not acquire suggestion access");
    await cardDetails.getByRole("button",{name:"Close",exact:true}).click();
    await timeline.getByRole("button",{name:"Detailed timeline",exact:true}).click();
    assert.equal(await court.inputValue(),"Court "+first.court);
    const lane=timeline.getByRole("article",{name:"Court "+first.court,exact:true});
    await lane.locator("details").filter({has:page.getByText(team.name,{exact:true})}).first().locator("summary").click();
    const teamRow=lane.locator("li.es-timeline-match").filter({has:page.getByText(team.name,{exact:true})}).first();
    await teamRow.getByText(team.name,{exact:true}).waitFor();
    for(const name of teams)assert.ok((await teamRow.innerText()).includes(name));
    await lane.getByText(singles.name,{exact:true}).first().waitFor();
    await teamRow.getByRole("button",{name:"Delay team match",exact:true}).click();
    const review=page.getByRole("dialog");
    await review.getByText("Other bookings stay put.",{exact:false}).waitFor();
    await review.getByRole("button",{name:"Custom",exact:true}).click();
    await review.getByLabel("Delay in minutes",{exact:true}).fill("120");
    await review.getByRole("button",{name:"Preview delay",exact:true}).click();
    await review.getByText("Nothing has changed yet.",{exact:false}).waitFor();
    await review.getByRole("button",{name:"Close",exact:true}).click();
    const beforeCourt=await court.inputValue();
    await teamRow.getByRole("button",{name:"Open match",exact:true}).click();
    const matchPanel=page.getByRole("dialog",{name:"Team match",exact:true});
    const matchDesk=matchPanel.getByRole("region",{name:"Private team tournament desk"});
    await matchDesk.getByRole("heading",{name:teams.join(" vs "),exact:true}).waitFor();
    assert.equal(await matchDesk.getByRole("button",{name:"Start match",exact:true}).count(),1,"Court panel focuses the selected line");
    await matchDesk.getByRole("button",{name:"Show all matches in this tie",exact:true}).click();
    assert.ok(await matchDesk.getByRole("button",{name:"Start match",exact:true}).count()>1);
    await matchDesk.getByRole("button",{name:"Show selected match only",exact:true}).click();
    assert.equal(await matchDesk.getByRole("button",{name:"Start match",exact:true}).count(),1);
    assert.ok(await matchPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
    await matchPanel.getByRole("button",{name:"Close",exact:true}).click();
    await matchPanel.waitFor({state:"detached"});
    assert.equal(await view.inputValue(),"courts");
    assert.equal(await court.inputValue(),beforeCourt);
    await teamRow.getByRole("button",{name:"Open division",exact:true}).click();
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    assert.equal(await division.inputValue(),team.id);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Harbour mobile: one division selector across Prepare and Live, no false rehearsal label, shared court timeline and a team delay preview.");
  }finally{await browser.close();}
}

// This runs in the synthetic Harbour closeout only, after confirmed recovery.
// The organiser starts and scores an actual line without navigating away from
// the court board; server-side checks still run with the same revision guards.
export async function verifyTeamCourtScoring({cookie,base,event,team,first,teams,beforeScore,width=1440}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(18000);
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    const nav=page.getByRole("navigation",{name:"Tournament progress"});
    if(width<640)await page.getByLabel("View",{exact:true}).selectOption("courts");
    else await nav.getByRole("button",{name:/^(Courts|Court board|Schedule)/}).click();
    const board=page.getByRole("region",{name:"All division courts",exact:true});
    await board.getByRole("region",{name:"Court cards",exact:true}).waitFor();
    const court=board.getByRole("combobox",{name:"Court",exact:true});
    const courtValue="Court "+first.court;
    await court.selectOption(courtValue);
    const lane=board.getByRole("article",{name:courtValue,exact:true});
    const time=Math.floor(first.start/60).toString().padStart(2,"0")+":"+String(first.start%60).padStart(2,"0");
    const row=lane.locator('.manshi-board-slot[data-time="'+time+'"]').filter({has:page.getByText(team.name,{exact:true})});
    await row.getByRole("button",{name:"Open match",exact:true}).click();
    const panel=page.getByRole("dialog",{name:"Team match",exact:true});
    const desk=panel.getByRole("region",{name:"Private team tournament desk"});
    await desk.getByRole("heading",{name:teams.join(" vs "),exact:true}).waitFor();
    await desk.getByRole("button",{name:"Start match",exact:true}).click();
    await panel.getByRole("status").filter({hasText:"Match started."}).waitFor();
    await beforeScore();
    await desk.getByRole("button",{name:"Enter score",exact:true}).click();
    const inputs=desk.getByRole("group",{name:"Game 1",exact:true}).getByRole("spinbutton");
    await inputs.nth(0).fill("11");
    await inputs.nth(1).fill("8");
    await desk.getByRole("button",{name:"Save score",exact:true}).click();
    await panel.getByRole("status").filter({hasText:"Score saved."}).waitFor();
    await desk.getByText(/won/, {exact:false}).first().waitFor();
    await panel.getByRole("button",{name:"Close",exact:true}).click();
    await panel.waitFor({state:"detached"});
    await board.waitFor();
    assert.equal(await court.inputValue(),courtValue);
    await row.locator('.manshi-board-match[data-match-state="Finished"]').waitFor({state:"attached"});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Team match started and scored from the shared court board at "+width+"px; board retained court filter and refreshed the finished match.");
  }finally{await browser.close();}
}

