import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

export async function verifyCommunityBrowser({base,signIn,query}){
  const [owner,guest]=await Promise.all([
    signIn("clinic-owner","Community Host",80),
    signIn("clinic-guest","Community Guest",81),
  ]);
  const organisation="community-test";
  await query("INSERT INTO wpu_organisations(id,name,status) VALUES(?,?,'verified')",organisation,"Community Test Club");
  await query(`INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id)
    SELECT ? , account_id,'organiser','organisation',? FROM wpu_auth_emails WHERE email_normalized=?`,
    crypto.randomUUID(),organisation,"clinic-owner@solo.wpu.test");
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  async function contextFor(session){
    const context=await browser.newContext({viewport:{width:390,height:850}});
    if(session){
      const [name,...value]=session.cookie.split("=");
      await context.addCookies([{name,value:value.join("="),url:"https://localhost",secure:true,httpOnly:true}]);
    }
    return context;
  }
  const host=await contextFor(owner), visitor=await contextFor(guest), signedOut=await contextFor();
  const organiser=await host.newPage();
  const publicPage=await visitor.newPage();
  const visitorPreview=await signedOut.newPage();
  const exact=(page,role,name)=>page.getByRole(role,{name,exact:true});
  const btn=name=>exact(organiser,"button",name);
  try{
    await organiser.goto(base+"/event-studio");
    const tournamentHeading=exact(organiser,"heading","Create your first tournament");
    assert.ok(await tournamentHeading.evaluate(heading=>parseFloat(getComputedStyle(heading).fontSize)<=26));
    const savedEvents=exact(organiser,"link","Saved events ↓");
    await savedEvents.click();
    assert.equal(new URL(organiser.url()).hash,"#es-saved-events");
    for(const kind of ["singles","doubles","team","clinic","social","festival"]){
      const art=await organiser.request.get(base+"/images/event-studio/"+kind+".webp");
      assert.equal(art.status(),200);
      assert.match(art.headers()["content-type"],/^image\/webp\b/);
    }
    for(const [kind,mode,width] of [["Clinic","Advance registration",320],["Social","Walk-in",390],["Festival","Free RSVP",1440]]){
      await organiser.setViewportSize({width,height:850});
      await organiser.goto(base+"/event-studio");
      await exact(organiser,"heading","Your events").waitFor();
      await exact(organiser,"heading","Community events").waitFor();
      assert.equal(await organiser.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await organiser.getByRole("button",{name:new RegExp("^"+kind+" ")}).click();
      await organiser.getByText("Private draft · not saved",{exact:true}).waitFor();
      await organiser.getByLabel("Event name").fill("Example "+kind);
      await organiser.getByLabel("Event date").fill("2027-04-20");
      await organiser.getByLabel("Venue",{exact:true}).fill("Fictional venue");
      await btn("Save details and edit programme").click();
      await organiser.getByText("Private draft · saved",{exact:true}).waitFor();
      const programme=exact(organiser,"heading","Programme");
      await programme.waitFor();
      await organiser.waitForFunction(()=>document.activeElement?.textContent==="Programme"&&document.activeElement?.tagName==="H2");
      const nav=organiser.getByRole("navigation",{name:"Event setup"});
      assert.equal(await nav.locator('[aria-current="step"]').textContent(),"Programme");
      for(const step of await nav.getByRole("button").all()){
        const box=await step.boundingBox();assert.ok(box&&box.height>=48&&box.width>=48);
      }
      assert.notEqual(await nav.getByRole("button",{name:"Programme",exact:true}).evaluate(node=>getComputedStyle(node).backgroundColor),await nav.getByRole("button",{name:"Details",exact:true}).evaluate(node=>getComputedStyle(node).backgroundColor));
      assert.equal(await organiser.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await btn(kind==="Clinic"?"Add session":"Add activity").click();
      await organiser.getByLabel("Name",{exact:true}).fill(kind+" activity");
      await organiser.getByText("Private draft · unsaved changes",{exact:true}).waitFor();
      await organiser.getByLabel("Starts at").fill("09:00");
      await organiser.getByLabel("Court or location").fill("Court 1");
      await btn("Save programme and set up registration").click();
      await organiser.getByText("Private draft · saved",{exact:true}).waitFor();
      const registration=exact(organiser,"heading","Registration and capacity");await registration.waitFor();
      await organiser.waitForFunction(()=>document.activeElement?.textContent==="Registration and capacity"&&document.activeElement?.tagName==="H2");
      await organiser.getByLabel("How people attend").selectOption({label:mode});
      await organiser.getByLabel("Number of places").fill("1");
      await btn("Save registration settings").click();
      await btn("Publish event page").click();
      await organiser.getByText("Page published",{exact:true}).waitFor();
      const path=await exact(organiser,"link","Open public page").getAttribute("href");
      await publicPage.goto(base+path);
      if(mode==="Walk-in"){
        await publicPage.getByText("Walk in and check in with the organiser when you arrive.",{exact:true}).waitFor();
        await btn("Attendance").click();
        await organiser.getByLabel("Walk-in name").fill("Fictional walk-in");
        await btn("Check in walk-in").click();
        await organiser.getByText("Attendance settings updated.",{exact:true}).waitFor();
      }else{
        await publicPage.getByText("Registration is closed.",{exact:true}).waitFor();
        await btn("Review registration").click();
        await btn("Open registration").click();
        await visitorPreview.goto(base+path);
        await exact(visitorPreview,"link","Sign in to reserve a place").waitFor();
        await publicPage.reload();
        await publicPage.getByLabel("Your name").fill("Community Guest");
        await exact(publicPage,"button","Confirm my place").click();
        await publicPage.getByText("Your place is confirmed.",{exact:true}).waitFor();
        await btn("Attendance").click();
        await btn("Check in Community Guest").click();
        await organiser.getByText("Attendance settings updated.",{exact:true}).waitFor();
      }
      await btn("Share").click();
      await organiser.getByLabel("Link destination").selectOption({label:"Programme"});
      assert.ok((await organiser.getByLabel("Public link").inputValue()).endsWith("#event-programme"));
      await organiser.getByRole("img",{name:"QR code for the selected public link"}).waitFor();
      const sign=organiser.waitForEvent("download");
      await btn("Download A4 sign PDF").click();
      const download=await sign;
      assert.equal(download.suggestedFilename(),kind.toLowerCase()+"-A4-sign.pdf");
      const pdf=await readFile(await download.path());
      assert.ok(pdf.subarray(0,8).equals(Buffer.from("%PDF-1.4")));
      assert.equal(await organiser.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    }
  } finally {
    await browser.close();
  }
  console.log("Clinic, Social and Festival published and ran through phone and desktop attendance and native share links.");
}

