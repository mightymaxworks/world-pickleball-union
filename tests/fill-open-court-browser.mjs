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
    const open=page.getByRole("button",{name:"Fill an open court",exact:true});
    const schedule=page.getByRole("list",{name:"Sample schedule"});
    const snapshot=await schedule.innerText();
    await open.click();
    await page.getByRole("button",{name:"Find an early offer"}).click();
    const options=page.getByRole("list",{name:"Early offers to review"});
    assert.equal(await options.getByRole("listitem").count(),1);
    await page.getByText("Why other matches stayed put").click();
    await page.getByText(/Outside the early-start window/).waitFor();
    await page.getByText(/shorten a player’s rest/).waitFor();
    await page.getByRole("button",{name:"Review early offer",exact:true}).click();
    const panel=page.getByRole("dialog",{name:"Review early offer"});
    await panel.getByText("Court 2 · 11:05–11:21").waitFor();
    const confirm=panel.getByRole("button",{name:"Confirm in rehearsal"});
    assert.equal(await confirm.isEnabled(),false);
    const checks=await panel.getByRole("checkbox").all();
    assert.equal(checks.length,4);
    for(const check of checks.slice(0,3))await check.check();
    assert.equal(await confirm.isEnabled(),false);
    assert.equal(await schedule.innerText(),snapshot);
    await panel.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await schedule.innerText(),snapshot);
    await open.click();
    await page.getByRole("button",{name:"Find an early offer"}).click();
    await page.getByRole("button",{name:"Review early offer",exact:true}).click();
    assert.equal(await confirm.isEnabled(),false);
    for(const check of await panel.getByRole("checkbox").all())await check.check();
    await confirm.click();
    await page.getByRole("status").filter({hasText:/Court 2 at 11:05.*published 11:25/}).waitFor();
    assert.match(await schedule.innerText(),/Jo vs Wen\s+Singles · Court 1 · 13:30/);
    assert.match(await schedule.innerText(),/Lin vs Sam\s+Singles · Court 3 · 11:20/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    await page.close();
    console.log("Fill an open court passed at "+width+"px with no server writes.");
  }
}finally{await browser.close();}
