import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.WPU_QA_BASE??"http://127.0.0.1:3106";
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
try{
  for(const width of [320,390,1440]){
    const page=await browser.newPage({viewport:{width,height:800},hasTouch:width<700});
    const writes=[],errors=[];
    page.on("request",r=>{if(!["GET","HEAD","OPTIONS"].includes(r.method()))writes.push(r.url());});
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+"/event-studio/workspace-practice");
    await page.getByRole("button",{name:"Courts",exact:true}).click();
    await page.getByRole("button",{name:"Courts",exact:true,pressed:true}).waitFor();
    const options=page.getByRole("button",{name:"Compare options",exact:true});
    const dialog=page.getByRole("dialog",{name:"Compare court recommendations"});
    for(const [scenario,winner,delta] of [["rescue",/Move courts.*Recommended/,18],["early",/Offer an earlier start.*Recommended/,22],["hold",/Keep court open.*Recommended/,0]]){
      await page.getByLabel("Scenario",{exact:true}).selectOption(scenario);
      await options.click();
      await dialog.getByRole("button",{name:winner}).waitFor();
      await dialog.getByText(delta+" min less estimated delay",{exact:true}).waitFor();
      await dialog.getByText(/See every match on this day/).click();
      await dialog.getByText(/Jo vs Nia/).waitFor();
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await dialog.getByRole("button",{name:"Close",exact:true}).click();
    }
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    await page.close();
    console.log("Court advisory scenarios passed at "+width+"px with no server writes.");
  }
}finally{await browser.close();}
