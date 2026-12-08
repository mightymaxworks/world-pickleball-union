import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";

const base="http://localhost:"+(process.env.WPU_SOLO_PORT??3100);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
try {
  for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:850}});
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const button=(name)=>page.getByRole("button",{name,exact:true});
    const gotoView=(value,label)=>width===390?page.getByLabel("View",{exact:true}).selectOption(value):
      page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:new RegExp("^"+label)}).click();
    await page.goto(base+"/_solo");
    await button("Switch to Organiser Passport").click();
    await page.getByText("Test Organiser",{exact:true}).first().waitFor();
    const {organisations}=await (await context.request.get(base+"/api/event-studio")).json();
    const singles=randomUUID(),doubles=randomUUID(),title="Division format draft "+width;
    const seed=await context.request.post(base+"/api/event-studio",{headers:{Origin:base},data:{action:"create",organisation:organisations[0].id,
      draft:{title,date:"2030-05-25",venue:"Test venue",timezone:"UTC",description:"",activities:[],divisions:[
        {id:doubles,name:"Open doubles",kind:"doubles",format:"pools",capacity:16,entry:{mode:"open"}},
        {id:singles,name:"Men’s Singles",kind:"mens-singles",format:"double-elimination",capacity:16,entry:{mode:"open"}},
      ]}}});
    assert.equal(seed.status(),201,await seed.text());
    const {event}=await seed.json();
    const writes=[];
    page.on("request",r=>{if(r.method()==="POST"&&new URL(r.url()).pathname.startsWith("/api/"))writes.push([new URL(r.url()).pathname,r.postDataJSON()?.action]);});
    await page.goto(base+"/event-studio");
    const open=()=>page.getByRole("button",{name:new RegExp(title)}).click();
    const division=page.getByRole("combobox",{name:"Division",exact:true});
    await open();
    await page.getByRole("heading",{name:"Overview",exact:true}).waitFor();
    assert.equal(await division.count(),0);
    await gotoView("courts","Courts");
    assert.equal(await division.count(),0);
    await gotoView("draw","Draw");
    const card=page.getByRole("region",{name:"Division draw format"});
    await card.getByRole("heading",{name:"Open doubles"}).waitFor();
    await card.getByRole("button",{name:"Edit format",exact:true}).click();
    const format=card.getByLabel("Format",{exact:true});
    assert.equal(await format.inputValue(),"pools");
    await division.selectOption(singles);
    await card.getByRole("heading",{name:"Men’s Singles",exact:true}).waitFor();
    assert.equal(await format.inputValue(),"double-elimination");
    const saved=page.waitForResponse(r=>r.request().method()==="POST"&&new URL(r.url()).pathname==="/api/event-studio"&&r.request().postDataJSON().action==="save");
    await format.selectOption("pools");
    assert.equal((await saved).status(),200);
    await card.getByRole("status").filter({hasText:"Saved to draft"}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    await page.getByText("Event options",{exact:true}).click();
    await button("Event settings").click();
    const singlesCard=page.getByRole("article").filter({has:page.getByRole("heading",{name:"Men’s Singles",exact:true})});
    const doublesCard=page.getByRole("article").filter({has:page.getByRole("heading",{name:"Open doubles",exact:true})});
    await singlesCard.getByLabel("Format",{exact:true}).waitFor();
    await division.selectOption(doubles);
    await doublesCard.getByLabel("Format",{exact:true}).waitFor();
    assert.equal(await singlesCard.getByLabel("Format",{exact:true}).count(),0);
    await singlesCard.getByRole("button",{name:"Edit Men’s Singles",exact:true}).click();
    assert.equal(await division.inputValue(),singles);
    await button("Programme").click();
    assert.equal(await division.count(),0);
    await button("Close settings").click();
    await button("Rehearse").click();
    await page.getByRole("heading",{name:"Set up rehearsal",exact:true}).waitFor();
    assert.equal(await division.count(),0);
    await button("Start rehearsal").click();
    const pools=page.getByRole("region",{name:"Pool stage standings",exact:true});
    await pools.getByRole("heading",{name:"Group A",exact:true}).waitFor();
    assert.equal(await division.inputValue(),singles);
    await gotoView("courts","Courts");
    const scope=page.getByRole("combobox",{name:"Court scope",exact:true});
    await scope.selectOption("all");
    await division.waitFor({state:"detached"});
    await scope.selectOption("division");
    await division.waitFor();
    assert.equal(await division.inputValue(),singles);
    const {events}=await (await context.request.get(base+"/api/event-studio")).json();
    const persisted=events.find(e=>e.id===event.id);
    assert.equal(persisted.publishedRevision,null);
    assert.deepEqual(persisted.draft.divisions.map(d=>[d.id,d.format]),[[doubles,"pools"],[singles,"pools"]]);
    assert.deepEqual(writes,[["/api/event-studio","save"]]);
    assert.equal((await context.request.get(base+"/events/"+event.slug)).status(),404);
    console.log(width+"px: draw editor and settings follow the selected division, hidden scopes stay hidden, rehearsal uses the saved format, and no publication or registration writes occurred.");
    await context.close();
  }
} finally {await browser.close();}
