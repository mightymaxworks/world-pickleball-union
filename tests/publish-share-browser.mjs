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
        {id:singles,name:"Men’s Singles",kind:"mens-singles",format:"double-elimination",capacity:8,entry:{mode:"open"}},
      ]}}});
    assert.equal(create.status(),201,await create.text());
    const {event}=await create.json(), publicURL=base+"/events/"+event.slug;
    const writes=[];
    page.on("request",r=>{if(r.method()==="POST"&&new URL(r.url()).pathname.startsWith("/api/event-studio"))writes.push(r.postDataJSON().action);});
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
    await share.getByRole("button",{name:"Copy announcement"}).click();
    await share.getByRole("status").filter({hasText:"Announcement copied."}).waitFor();
    assert.match(await clipboard(),new RegExp(title));
    assert.match(await clipboard(),/Registration is not open/);
    assert.equal(await share.getByText("Division links").count(),0);
    assert.deepEqual(writes,["publish"]);
    await share.getByRole("button",{name:"Show QR code"}).click();
    const download=share.getByRole("link",{name:"Download QR code"});
    const qr=share.getByRole("img",{name:"QR code for the public event page"});
    await qr.waitFor();
    assert.match(await download.getAttribute("href"),/^data:image\/png;base64,/);
    const png=await qr.evaluate(async img=>{
      await img.decode();
      const size=256, canvas=document.createElement("canvas");
      canvas.width=size;canvas.height=size;
      const ctx=canvas.getContext("2d");ctx.imageSmoothingEnabled=false;
      ctx.drawImage(img,0,0,size,size);
      return Array.from(ctx.getImageData(0,0,size,size).data);
    });
    const decoded=jsQR(new Uint8ClampedArray(png),256,256);
    assert.equal(decoded?.data,publicURL);
    assert.equal((await publicPage.goto(decoded.data)).status(),200);
    await publicPage.getByRole("heading",{name:title,exact:true}).waitFor();
    await publicPage.getByText("Registration not open",{exact:true}).waitFor();
    await button("Live").click();
    await liveReadiness.getByText("Registration has not been opened.",{exact:true}).waitFor();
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
    await share.getByRole("button",{name:"Copy announcement"}).click();
    await share.getByRole("status").filter({hasText:"Announcement copied."}).waitFor();
    assert.match(await clipboard(),/Registration is open for Club doubles/);
    await share.getByText("Division links",{exact:true}).click();
    const register=await share.getByRole("link",{name:"Register for Club doubles"}).getAttribute("href");
    await share.getByRole("button",{name:"Copy registration link"}).click();
    await share.getByRole("status").filter({hasText:"Club doubles registration link copied."}).waitFor();
    assert.equal(await clipboard(),base+register);
    assert.equal((await publicPage.goto(base+register)).status(),200);
    await publicPage.getByRole("heading",{name:"Club doubles",exact:true}).waitFor();
    await readiness.getByRole("button",{name:"Open live check-in",exact:true}).first().click();
    await page.getByText("No confirmed pairs yet.",{exact:true}).waitFor();
    assert.equal(await page.getByRole("combobox",{name:"Division",exact:true}).count(),0);
    assert.deepEqual(writes,["publish","save-setups","open"]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log(width+"px · Publish → signed-out public page and decoded QR → division setup and explicit opening → working signup link → live check-in.");
    await visitor.close();await ctx.close();
  }
}finally{await browser.close();}
