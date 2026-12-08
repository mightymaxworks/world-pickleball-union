import assert from "node:assert/strict";
import {chromium} from "playwright";

const base="http://localhost:"+(process.env.WPU_SOLO_PORT??3100);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  page.setDefaultTimeout(8000);
  const posts=[],navigation=[],errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(r.method()==="POST")posts.push(r.url());});
  try{
    const url=base+"/event-studio/court-delay-rehearsal";
    await page.goto(url);
    await page.getByRole("heading",{name:"Rehearse a court delay"}).waitFor();
    page.on("request",req=>{if(req.isNavigationRequest()&&req.frame()===page.mainFrame())navigation.push(req.url());});
    const board=page.getByRole("region",{name:"Court timeline",exact:true});
    const delayed=board.getByRole("button",{name:"Running late?",exact:true});
    const snapshot=()=>board.locator(".es-timeline-match").evaluateAll(items=>items.map(el=>el.getAttribute("data-time")));
    const before=await snapshot();
    const active=board.locator('[data-state="In play"]');
    assert.equal(await active.count(),1);
    assert.equal(await active.getByRole("button").count(),0);
    await delayed.first().click();
    const pane=page.getByRole("dialog",{name:"Running late?",exact:true});
    assert.equal(await pane.getByRole("button",{name:"15 min",exact:true}).getAttribute("aria-pressed"),"true");
    await pane.getByRole("button",{name:"Custom",exact:true}).click();
    await pane.getByLabel("Delay in minutes").fill("15");
    await pane.getByRole("button",{name:"Preview delay",exact:true}).click();
    const reviewed=pane.getByRole("region",{name:"Matches that will move"});
    await reviewed.getByText("Nothing has changed yet.",{exact:false}).waitFor();
    const moves=await reviewed.locator("li").allTextContents();
    assert.equal(moves.length,4);
    assert.match(moves[0],/Before \d\d:\d\d.*After \d\d:\d\d/);
    assert.deepEqual(await snapshot(),before);
    assert.ok(await pane.evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth+1));
    await pane.getByRole("button",{name:"Close",exact:true}).click();
    assert.deepEqual(await snapshot(),before);
    await delayed.first().click();
    await pane.getByRole("button",{name:"Preview delay",exact:true}).click();
    await pane.getByRole("button",{name:"Apply in rehearsal",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Rehearsal delay confirmed. 4 matches moved."}).waitFor();
    const after=await snapshot();
    assert.equal(after[0],before[0]);
    const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
    assert.deepEqual(after.slice(1).map(minute),before.slice(1).map(t=>minute(t)+15));
    await page.getByRole("button",{name:"Reset practice",exact:true}).click();
    assert.deepEqual(await snapshot(),before);
    assert.deepEqual(posts,[]);
    assert.deepEqual(navigation,[]);
    assert.deepEqual(errors,[]);
    console.log("Court delay rehearsal browser acceptance passed at "+width+"px.");
  }finally{await page.close();}
}
await browser.close();
