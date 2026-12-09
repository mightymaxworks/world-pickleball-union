import assert from "node:assert/strict";
import { chromium } from "playwright";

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
