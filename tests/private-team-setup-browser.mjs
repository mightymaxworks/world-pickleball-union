import assert from "node:assert/strict";
import {chromium} from "playwright";

export async function verifyPrivateTeamSetupBrowser(base,event,organiser){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try {
    const width=Number(process.env.WPU_QA_TEAM_WIDTH??390);
    const context=await browser.newContext({viewport:{width,height:850}});
    await context.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(base+"/event-studio?event="+event);
    const setup=page.getByRole("region",{name:"Team event setup",exact:true});
    await setup.getByText(/5 match lines per team tie/).waitFor();
    await setup.getByRole("button",{name:"Change team rules",exact:true}).click();
    await setup.getByLabel("Starting format").selectOption("club");
    await setup.getByRole("button",{name:"Save private team rules",exact:true}).click();
    await setup.getByText(/3 match lines per team tie/).waitFor();
    await page.reload();
    await setup.getByText(/3 match lines per team tie/).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    await setup.getByRole("button",{name:"Open Teams and check-in",exact:true}).click();
    const teams=page.getByRole("region",{name:"Teams and check-in",exact:true});
    await teams.getByText(/0 of six teams checked in/).waitFor();
    assert.equal(await teams.getByRole("button",{name:"Lock team draw",exact:true}).count(),0);
    if(width===390)await page.getByLabel("View",{exact:true}).selectOption({label:"Overview"});
    else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Overview/}).click();
    await setup.getByRole("button",{name:"Rehearse these rules",exact:true}).click();
    await page.getByText(/Each fixture has 3 matches/).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    console.log("Team presets, saved rules, check-in navigation and same-format rehearsal verified at "+width+" px.");
  } finally {await browser.close();}
}
