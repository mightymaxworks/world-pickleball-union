import assert from "node:assert/strict";
import {chromium} from "playwright";

export async function verifyOfficialScoring({base,cookie,retryAfterCommit=false}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:800},hasTouch:true});
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    page.setDefaultTimeout(12000);
    await page.goto(base+"/event-studio/official");
    await page.getByRole("heading",{name:"My matches",exact:true}).waitFor();
    await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
    await page.getByRole("heading",{name:"我的比赛",exact:true}).waitFor();
    await page.getByRole("button",{name:/^管理 /}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    await page.reload();
    await page.getByRole("button",{name:/^管理 /}).waitFor();
    await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
    const card=page.getByRole("button",{name:/^Manage /});
    await card.waitFor();
    assert.ok(await card.locator(".es-player-avatar").count()>0,"Assigned match card includes player identities");
    assert.ok((await card.boundingBox()).height>=48);
    const assigned=page.getByRole("region",{name:"Assigned matches",exact:true});
    const cardRow=assigned.getByRole("listitem").filter({has:card});
    assert.equal(await cardRow.getByRole("button").count(),1,"One direct action per assigned match.");
    await cardRow.getByText(/Venue time · .* · /).waitFor();
    await page.setViewportSize({width:320,height:780});
    await page.evaluate(()=>document.documentElement.style.fontSize="200%");
    assert.ok(await card.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    await page.evaluate(()=>document.documentElement.style.fontSize="");
    await page.setViewportSize({width:390,height:800});
    await card.focus();await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.activeElement?.matches("h2.es-role-match-names"));
    await page.getByRole("button",{name:"Start match",exact:true}).click();
    await page.getByText("Match started. The desk can see that the court is occupied.").waitFor();
    const alternate=page.getByText("Enter a finished score or free the court",{exact:true});
    if(await alternate.isVisible())await alternate.click();
    await page.getByRole("button",{name:"Court free",exact:true}).click();
    await page.getByText("Court free · Score needed",{exact:true}).waitFor();
    // Returning to the landing page must not hide an incomplete score.
    await page.getByRole("button",{name:"All assigned matches",exact:true}).click();
    await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Assigned matches");
    const nextAction=page.getByRole("region",{name:"Next referee action",exact:true});
    await nextAction.getByRole("heading",{name:"Score needed",exact:true}).waitFor();
    const report=nextAction.getByRole("button",{name:"Report this score",exact:true});
    assert.ok((await report.boundingBox()).height>=48);
    await page.setViewportSize({width:1440,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    await page.setViewportSize({width:390,height:800});
    // The actual card also opens the score form in one activation.
    await card.click();
    const scores=page.getByRole("spinbutton",{name:/Game 1 score for/});
    await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
    await page.getByRole("button",{name:"提交赛果",exact:true}).waitFor();
    await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
    await scores.nth(0).fill("11");
    await scores.nth(1).fill("7");
    assert.equal(await page.getByRole("combobox",{name:"Outcome",exact:true}).count(),0);
    let firstReceipt;
    let sent=0;
    await page.route("**/api/event-studio/official",async route=>{
      if(route.request().method()!=="POST")return route.continue();
      if(!retryAfterCommit)return route.abort();
      const body=route.request().postDataJSON();
      if(++sent===1){
        firstReceipt=body.receipt;
        const committed=await route.fetch();
        assert.equal(committed.status(),200);
        return route.abort(); // The scorer never sees the successful response.
      }
      assert.equal(body.receipt,firstReceipt);
      return route.continue();
    });
    await page.getByRole("button",{name:"Submit result",exact:true}).click();
    await page.getByText(/Score not confirmed as sent/).waitFor();
    await page.getByRole("heading",{name:"Saved score to sync",exact:true}).waitFor();
    await page.reload();
    await page.getByRole("heading",{name:"Saved score to sync",exact:true}).waitFor();
    if(retryAfterCommit){
      await page.getByRole("button",{name:"Retry saved score",exact:true}).click();
      await page.getByText("Score sent to the desk for verification.",{exact:true}).waitFor();
      assert.equal(await page.getByRole("heading",{name:"Saved score to sync",exact:true}).count(),0);
      assert.equal(sent,2);
    }else{
      // Leave room for the older regression to exercise report return through HTTP.
      await page.getByText("Discard local copy",{exact:true}).click();
      await page.getByRole("button",{name:"Discard saved copy",exact:true}).click();
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    console.log("Mobile officials view: dropped-connection recovery survived a reload."+ (retryAfterCommit?" The same receipt was retried after the original report had already committed.":""));
    return firstReceipt;
  }finally{await browser.close();}
}



