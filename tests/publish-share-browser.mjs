import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import jsQR from "jsqr";

const base="http://localhost:"+(process.env.WPU_SOLO_PORT??3100);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
try{
  for(const width of [390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:850},permissions:["clipboard-read","clipboard-write"]});
    const visitor=await browser.newContext();
    const page=await ctx.newPage(), publicPage=await visitor.newPage();
    page.setDefaultTimeout(12000);
    const button=(name)=>page.getByRole("button",{name,exact:true});
    const share=page.getByRole("region",{name:"Share event"});
    const readiness=page.getByRole("region",{name:"Event readiness"});
    const liveReadiness=page.getByRole("region",{name:"Live readiness"});
    const id=randomUUID(), singles=randomUUID(), title="First match "+width;
    await page.goto(base+"/_solo");
    await button("Switch to Organiser Passport").click();
    await page.getByText("Test Organiser",{exact:true}).first().waitFor();
    const {organisations}=await (await ctx.request.get(base+"/api/event-studio")).json();
    const create=await ctx.request.post(base+"/api/event-studio",{headers:{Origin:base},data:{action:"create",organisation:organisations[0].id,
      draft:{title,date:"2030-05-25",venue:"Test venue",timezone:"UTC",description:"",activities:[],divisions:[
        {id,name:"Club doubles",kind:"doubles",format:"pools",capacity:8,entry:{mode:"open"}},
        {id:singles,name:"Men’s Singles",kind:"mens-singles",format:"pools",capacity:8,entry:{mode:"open"}},
      ]}}});
    assert.equal(create.status(),201,await create.text());
    const {event}=await create.json(), publicURL=base+"/events/"+event.slug;
    const writes=[];
    page.on("request",r=>{if(r.method()==="POST"&&["/api/event-studio","/api/event-studio/entries","/api/event-studio/run"].includes(new URL(r.url()).pathname))writes.push(r.postDataJSON().action);});
    await page.goto(base+"/event-studio");
    await page.getByRole("button",{name:new RegExp(title)}).click();
    assert.equal((await visitor.request.get(publicURL)).status(),404);
    await readiness.getByRole("button",{name:"Review & publish",exact:true}).click();
    await button("Publish event page").click();
    await button("Publish event").click();
    await share.waitFor();
    const clipboard=()=>page.evaluate(()=>navigator.clipboard.readText());
    await share.getByRole("button",{name:"Copy link",exact:true}).click();
    await share.getByRole("status").filter({hasText:"Event link copied."}).waitFor();
    assert.equal(await clipboard(),publicURL);
    const kit=page.getByRole("dialog",{name:"Share kit"});
    const openKit=()=>share.getByRole("button",{name:"Create share kit"}).click();
    await openKit();
    const message=kit.getByLabel("Your message",{exact:true});
    const caption=kit.locator("[data-share-caption]");
    const copyAnnouncement=async()=>{
      await kit.getByRole("button",{name:"Copy announcement",exact:true}).click();
      await kit.getByRole("status").filter({hasText:"Announcement copied."}).waitFor();
    };
    await message.fill("Register now and bring a friend.");
    await kit.getByRole("alert").filter({hasText:"Registration isn’t open."}).waitFor();
    assert.equal(await kit.getByRole("button",{name:"Copy announcement"}).isDisabled(),true);
    await message.fill("Bring a friend and enjoy a day at the courts.");
    await copyAnnouncement();
    assert.match(await clipboard(),new RegExp(title));
    assert.match(await clipboard(),/Bring a friend/);
    assert.match(await clipboard(),/Registration is not open/);
    assert.equal(await share.getByText("Division links").count(),0);
    assert.deepEqual(writes,["publish"]);

    const unauth=await visitor.request.post(base+"/api/event-studio/share-kit",{headers:{Origin:base},data:{event:event.id,tone:"bilingual",message:"",language:"english"}});
    assert.equal(unauth.status(),401);
    await kit.getByRole("button",{name:"Draft for WeChat"}).click();
    if(process.env.WPU_QA_SHARE_AI==="1"){
      await kit.getByText("AI suggestion",{exact:true}).waitFor();
      assert.match(await message.inputValue(),/Bring a friend/);
      await kit.getByRole("button",{name:"Use suggestion"}).click();
      assert.match(await message.inputValue(),/球场见/);
      assert.match(await caption.innerText(),/目前未开放报名/);
    }else{
      await kit.getByRole("status").filter({hasText:"AI suggestions are unavailable"}).waitFor();
    }
    await message.fill("Bring a friend and enjoy a day at the courts.");
    const download=kit.getByRole("link",{name:"Download poster",exact:true});
    const poster=kit.getByRole("img",{name:"Poster preview for "+title});
    await poster.waitFor();
    const original=await download.getAttribute("href");
    assert.match(original,/^data:image\/png;base64,/);
    const photo=await page.evaluate(()=>{
      const c=document.createElement("canvas");c.width=320;c.height=200;
      const g=c.getContext("2d");g.fillStyle="#526dec";g.fillRect(0,0,320,200);
      return c.toDataURL("image/png").split(",")[1];
    });
    await kit.getByLabel("Event photo or logo").setInputFiles({name:"venue.png",mimeType:"image/png",buffer:Buffer.from(photo,"base64")});
    await kit.getByRole("button",{name:"Remove photo"}).waitFor();
    await kit.getByLabel("Format",{exact:true}).selectOption("portrait");
    await poster.waitFor();
    assert.match(await download.getAttribute("download"),/-portrait\.png$/);
    assert.notEqual(await download.getAttribute("href"),original);
    await kit.getByRole("button",{name:"Save draft on this device"}).click();
    await kit.getByText("Draft saved on this device.",{exact:true}).waitFor();
    await kit.getByRole("button",{name:"Close",exact:true}).click();
    await page.waitForURL(url=>url.searchParams.get("event")===event.id);
    await page.reload();
    await share.waitFor();
    assert.equal(new URL(page.url()).searchParams.get("event"),event.id);
    await openKit();
    assert.equal(await message.inputValue(),"Bring a friend and enjoy a day at the courts.");
    assert.equal(await kit.getByLabel("Format",{exact:true}).inputValue(),"portrait");
    await kit.getByRole("button",{name:"Remove photo"}).waitFor();
    assert.match(await kit.getByRole("link",{name:"Download plain QR"}).getAttribute("href"),/^data:image\/png;base64,/);
    let decoded;
    for(const format of ["portrait","square"]){
      await kit.getByLabel("Format",{exact:true}).selectOption(format);
      await poster.waitFor();
      const png=await poster.evaluate(async img=>{
        await img.decode();
        const c=document.createElement("canvas");c.width=390;c.height=Math.round(390*img.naturalHeight/img.naturalWidth);
        const g=c.getContext("2d");g.drawImage(img,0,0,c.width,c.height);
        const packed=new Image();packed.src=c.toDataURL("image/jpeg",.65);await packed.decode();
        g.drawImage(packed,0,0);
        return {width:c.width,height:c.height,data:Array.from(g.getImageData(0,0,c.width,c.height).data)};
      });
      decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
      assert.equal(decoded?.data,publicURL);
    }
    assert.equal(await kit.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    if(process.env.WPU_QA_SHARE_SCREENSHOT)await kit.screenshot({path:"/tmp/wpu-share-kit-"+width+".png"});
    await kit.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal((await publicPage.goto(decoded.data)).status(),200);
    await publicPage.getByRole("heading",{name:title,exact:true}).waitFor();
    await publicPage.getByText("Registration not open",{exact:true}).waitFor();
    await button("Event day").click();
    const doublesReadiness=liveReadiness.getByRole("listitem").filter({hasText:"Club doubles"});
    await doublesReadiness.getByText("Not set up",{exact:true}).waitFor();
    await doublesReadiness.getByText("Set up Passport registration or add an organiser roster before going live.",{exact:true}).waitFor();
    await liveReadiness.getByText("Live singles isn’t enabled for this event.").waitFor();
    await liveReadiness.getByRole("listitem").filter({hasText:"Club doubles"}).getByRole("button",{name:"Review setup"}).click();
    await page.getByLabel("Entry deadline date").fill("2030-05-24");
    await page.getByLabel(/Deadline time/).first().selectOption("20");
    await page.getByLabel(/Organiser contact email/).fill("tester@example.test");
    await button("Save registration settings").click();
    await button("Open registration for Club doubles").click();
    assert.deepEqual(writes,["publish","save-setups"]);
    await button("Confirm and open registration").click();
    await button("Share event").click();
    await share.getByText("Registration open for 1 division.").waitFor();
    await openKit();
    await copyAnnouncement();
    assert.match(await clipboard(),/Registration is open for Club doubles/);
    assert.match(await clipboard(),/Bring a friend/);
    await kit.getByRole("button",{name:"Close",exact:true}).click();
    await share.getByText("Division links",{exact:true}).click();
    const register=await share.getByRole("link",{name:"Register for Club doubles"}).getAttribute("href");
    await share.getByRole("button",{name:"Copy registration link"}).click();
    await share.getByRole("status").filter({hasText:"Club doubles registration link copied."}).waitFor();
    assert.equal(await clipboard(),base+register);
    assert.equal((await publicPage.goto(base+register)).status(),200);
    await publicPage.getByRole("heading",{name:"Club doubles",exact:true}).waitFor();
    await readiness.getByRole("button",{name:"Open live check-in",exact:true}).first().click();
    await page.getByText("No confirmed pairs yet.",{exact:true}).waitFor();
    const selector=page.getByRole("region",{name:"Switch division",exact:true});
    assert.equal(await selector.getByRole("combobox").count(),0);
    assert.equal(await selector.getByRole("button").count(),0,"A single division does not get a switch input.");
    assert.deepEqual(writes,["publish","save-setups","open"]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    const listed=await (await ctx.request.get(base+"/api/event-studio")).json();
    const saved=listed.events.find(item=>item.id===event.id);
    const removed=await ctx.request.post(base+"/api/event-studio",{headers:{Origin:base},data:{
      action:"save",id:event.id,revision:saved.revision,
      draft:{...saved.draft,divisions:saved.draft.divisions.filter(division=>division.id!==singles)},
    }});
    assert.equal(removed.status(),200,await removed.text());
    await page.goto(base+"/event-studio?"+new URLSearchParams({event:event.id,step:"live"}));
    if(width===390)await page.getByLabel("View",{exact:true}).selectOption("results");
    else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Results/}).click();
    const closeout=page.getByRole("region",{name:"Event closeout"});
    const singlesRow=closeout.getByRole("listitem").filter({hasText:"Men’s Singles"});
    await singlesRow.getByText("Removed from draft · Still published",{exact:true}).waitFor();
    await closeout.getByRole("button",{name:"Review programme changes",exact:true}).click();
    await button("Publish changes").click();
    await button("Publish event").click();
    await closeout.getByRole("listitem").filter({hasText:"Club doubles"}).waitFor();
    await singlesRow.waitFor({state:"hidden"});
    console.log(width+"px · Publish → saved share kit and decoded compressed posters → signed-out public page → division setup and explicit opening → working signup link → live check-in.");
    await visitor.close();await ctx.close();
  }
}finally{await browser.close();}

