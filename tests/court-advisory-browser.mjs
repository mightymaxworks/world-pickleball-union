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
      ["rescue",/Try Court 2 instead/,"11:15 AM · Same start time"],
      ["early",/Ask to start earlier/,"Currently booked for 11:15 AM. Every player must agree first."],
      ["hold",/Leave the court free/,"Some players have not checked in yet."]
    ]){
      await page.getByLabel("Scenario",{exact:true}).selectOption(scenario);
      await card.getByRole("heading",{name:heading}).waitFor();
      await card.getByText(line,{exact:true}).waitFor();
      await card.getByText("Suggestion only. Nothing has changed.",{exact:true}).waitFor();
      assert.equal(await timeline.getByRole("complementary",{name:"Court recommendation"}).count(),1);
      assert.equal(await card.getByText("Other options",{exact:true}).isVisible(),false);
      await card.getByText("See who’s affected",{exact:true}).click();
      if(scenario==="rescue"){
        await card.getByRole("heading",{name:"Matches that could change"}).waitFor();
        await card.getByText("If nothing changes",{exact:true}).first().waitFor();
        await card.getByText("With this suggestion",{exact:true}).first().waitFor();
        await card.getByText(/11:50 AM on Court 3/).first().waitFor();
        assert.equal(await card.getByText("Jo vs Nia",{exact:true}).isVisible(),false);
        await card.getByText(/See all matches/).click();
        await card.getByText("Jo vs Nia",{exact:true}).waitFor();
        assert.equal(await card.getByRole("button",{name:/Ask to start earlier/}).isVisible(),false);
        await card.getByText("Other options",{exact:true}).click();
        await card.getByRole("button",{name:/Ask to start earlier/}).click();
        await card.getByRole("region",{name:"Ask to start earlier",exact:true}).getByText(/11:10 AM on Court 2.*Currently booked for 11:15 AM/).waitFor();
      }
      assert.equal(await card.getByRole("button",{name:/book|apply|confirm|notify/i}).count(),0);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    }
    if(width===390){
      await page.getByLabel("Scenario",{exact:true}).selectOption("rescue");
      const impact=card.getByText("See who’s affected",{exact:true});
      assert.ok((await impact.boundingBox()).height>=44,"Impact must be an easy tap target");
      await page.addStyleTag({content:"html { font-size: 200% !important; }"});
      await impact.focus();
      await impact.press("Enter");
      await card.getByRole("heading",{name:"Matches that could change"}).waitFor();
      assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Enlarged card text must wrap");
    }
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    await page.close();
    console.log("Court advisory scenarios passed at "+width+"px with no server writes.");
  }
}finally{await browser.close();}
