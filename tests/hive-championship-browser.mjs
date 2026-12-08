import assert from "node:assert/strict";
import {chromium} from "playwright";

const base=process.env.WPU_TEST_BASE??"http://localhost:"+(process.env.WPU_SOLO_PORT??3100);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
const url=base+"/event-studio/championship-rehearsal";
try{
  for(const mode of ["clean","disrupted"]){
    const width=mode==="clean"?1440:390;
    const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});
    const errors=[],writes=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(!["GET","HEAD","OPTIONS"].includes(r.method()))writes.push(r.url());});
    const button=(name)=>page.getByRole("button",{name,exact:true});
    const click=async name=>button(name).click();
    const task=page.getByRole("region",{name:"Current task"});
    const current=async text=>task.getByText(text,{exact:false}).first().waitFor();
    await page.goto(url);
    await click("Start "+mode+" run");
    await click("Register from practice Passport");
    await current("Doubles entry pending");
    await page.reload();
    await button("Confirm doubles partnership").waitFor();
    await click("Confirm doubles partnership");
    if(mode==="disrupted")await click("Process withdrawal and promote next entry");
    await click("Submit eligible lineup");
    if(mode==="disrupted")await current("Ineligible men’s 35+ lineup refused");
    await click("Check in field and lock entries");
    await click("Generate championship schedule");
    if(mode==="disrupted"){
      await click("Log Court 2 overrun and Court 5 closure");
      await click("Preview court recovery");
      const preview=page.getByRole("region",{name:"Court recovery preview"});
      await preview.getByText("No changes applied yet.",{exact:false}).waitFor();
      assert.equal(await preview.getByText("Before",{exact:false}).count()>=3,true);
      assert.equal(await preview.getByText("After",{exact:false}).count()>=3,true);
      assert.equal(await page.getByRole("complementary",{name:"Affected player's schedule"}).count(),0);
      await click("Apply to rehearsal schedule");
      await page.getByRole("complementary",{name:"Affected player's schedule"}).waitFor();
    }
    await click("Simulate all pool matches");
    if(mode==="disrupted"){
      await click("Review corrected pool score");
      await page.getByText("Before correction",{exact:true}).waitFor();
      await page.getByText("After correction",{exact:true}).waitFor();
    }
    await click("Lock qualifiers and seed knockout");
    if(mode==="disrupted"){
      await click("Start first knockout match");
      await click("Check late qualification correction");
      await current("Late pool correction blocked");
      await click("Run two-official score conflict");
      await current("identical retry ignored");
    }
    await click("Simulate remaining matches");
    await click("Verify results");
    await click("Publish practice results");
    await page.getByRole("heading",{name:"Published practice edition 1"}).waitFor();
    if(mode==="disrupted"){
      await click("Correct championship final score");
      await current("Practice edition 1 is still published");
      await click("Verify and republish correction");
      await page.getByRole("heading",{name:"Published practice edition 2"}).waitFor();
      assert.equal(await page.getByRole("heading",{name:"Published practice edition 1"}).count(),0);
    }
    await click("Practice Passport");
    await page.getByLabel("Mixed doubles player",{exact:true}).waitFor();
    await click("Practice rankings");
    await page.getByText("One entry per player for the current edition.",{exact:false}).waitFor();
    const download=page.waitForEvent("download");
    await click("Export practice results");
    assert.equal((await download).suggestedFilename(),"wpu-practice-championship.csv");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes,[]);
    await page.close();
    console.log("Hive "+mode+" rehearsal passed in Chromium at "+width+"px.");
  }
}finally{await browser.close();}
