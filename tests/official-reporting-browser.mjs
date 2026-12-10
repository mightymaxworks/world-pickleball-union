import assert from "node:assert/strict";
import {chromium} from "playwright";

export async function verifyOfficialScoring({base,cookie}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:800},hasTouch:true});
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    page.setDefaultTimeout(12000);
    await page.goto(base+"/event-studio/official");
    await page.getByRole("button",{name:"Open match",exact:true}).click();
    await page.getByRole("button",{name:"Start match",exact:true}).click();
    await page.getByText("Match started. The desk can see that the court is occupied.").waitFor();
    await page.getByRole("button",{name:"Court free",exact:true}).click();
    await page.getByText("Court free · Score needed",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Report game scores",exact:true}).click();
    const scores=page.getByRole("spinbutton",{name:/Game 1 score for/});
    await scores.nth(0).fill("11");
    await scores.nth(1).fill("7");
    assert.equal(await page.getByRole("combobox",{name:"Outcome",exact:true}).count(),0);
    await page.route("**/api/event-studio/official",route=>route.request().method()==="POST"?route.abort():route.continue());
    await page.getByRole("button",{name:"Submit result",exact:true}).click();
    await page.getByText(/Score not confirmed as sent/).waitFor();
    await page.getByRole("heading",{name:"Saved score to sync",exact:true}).waitFor();
    await page.reload();
    await page.getByRole("heading",{name:"Saved score to sync",exact:true}).waitFor();
    // Leave room for the HTTP suite to exercise the return and verification flow.
    await page.getByText("Discard local copy",{exact:true}).click();
    await page.getByRole("button",{name:"Discard saved copy",exact:true}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    console.log("Mobile officials view: game scores only, court release and dropped-connection recovery survived a reload.");
  }finally{await browser.close();}
}
