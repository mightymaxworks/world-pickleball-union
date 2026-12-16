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
    await division.selectOption(doubles.id);
    await page.getByRole("region",{name:"Teams and check-in"}).waitFor({state:"detached"});
    await division.selectOption(team.id);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await view.selectOption("draw");
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    assert.equal(await division.inputValue(),team.id);
    await division.selectOption(singles.id);
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor({state:"detached"});
    await view.selectOption("courts");
    await division.waitFor({state:"detached"});
    const timeline=page.getByRole("region",{name:"All division courts",exact:true});
    const court=timeline.getByRole("combobox",{name:"Court",exact:true});
    await court.selectOption("Court "+first.court);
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
    await teamRow.getByRole("button",{name:"Open division",exact:true}).click();
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    assert.equal(await division.inputValue(),team.id);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Harbour mobile: one division selector across Prepare and Live, no false rehearsal label, shared court timeline and a team delay preview.");
  }finally{await browser.close();}
}
