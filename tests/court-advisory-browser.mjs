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
    const timeline=page.getByRole("region",{name:"Recommendation timeline"});
    const card=timeline.getByRole("complementary",{name:"Court recommendation"});
    for(const [scenario,heading,line] of [
      ["rescue",/Move Kai vs Ali to Court 2/,"Same start time · 11:15"],
      ["early",/Possible early start for Kai vs Ali/,"Players must agree. Check-in is not consent."],
      ["hold",/Keep court open/,"Some nearby matches are still waiting for check-in."]
    ]){
      await page.getByLabel("Scenario",{exact:true}).selectOption(scenario);
      await card.getByRole("heading",{name:heading}).waitFor();
      await card.getByText(line,{exact:true}).waitFor();
      assert.equal(await timeline.getByRole("complementary",{name:"Court recommendation"}).count(),1);
      assert.equal(await card.getByText("Compare alternatives",{exact:true}).isVisible(),false);
      await card.getByText("See impact",{exact:true}).click();
      if(scenario==="rescue"){
        await card.getByRole("heading",{name:"Affected matches"}).waitFor();
        await card.getByText(/Court 3 · 11:50/).first().waitFor();
        assert.equal(await card.getByText("Jo vs Nia",{exact:true}).isVisible(),false);
        await card.getByText(/See every match on this day/).click();
        await card.getByText("Jo vs Nia",{exact:true}).waitFor();
        assert.equal(await card.getByRole("button",{name:/Offer an earlier start/}).isVisible(),false);
        await card.getByText("Compare alternatives",{exact:true}).click();
        await card.getByRole("button",{name:/Offer an earlier start/}).click();
        await card.getByRole("region",{name:"Offer an earlier start",exact:true}).getByText(/11:10 instead of 11:15/).waitFor();
      }
      assert.equal(await card.getByRole("button",{name:/book|apply|confirm|notify/i}).count(),0);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    }
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    await page.close();
    console.log("Court advisory scenarios passed at "+width+"px with no server writes.");
  }
}finally{await browser.close();}
