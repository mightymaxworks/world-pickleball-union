import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyOrganiserSignInBrowser({base,seedSignInCode,app}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const [actor,existing,width] of [["returning-applicant",true,1440],["mobile-new-applicant",false,390]]){
      const challenge=await seedSignInCode(actor);
      const context=await browser.newContext({viewport:{width,height:850},extraHTTPHeaders:{"cf-connecting-ip":"192.0.2.94"}});
      const page=await context.newPage();
      let requests=0;
      // This loopback fixture has already seeded the code. No real email is sent.
      await page.route(base+"/api/auth/request-code",async route=>{
        requests++;
        assert.deepEqual(route.request().postDataJSON(),{email:challenge.email});
        await route.fulfill({status:200,json:{ok:true}});
      });
      await page.goto(base+app);
      await page.getByRole("heading",{name:"Continue with email",exact:true}).waitFor();
      await page.getByLabel("Email address").fill(challenge.email);
      await page.getByRole("button",{name:"Send verification code",exact:true}).click();
      await page.getByLabel("Verification code").fill(challenge.code);
      await page.getByRole("button",{name:"Verify and continue",exact:true}).click();
      if(!existing){
        await page.getByRole("heading",{name:"Finish creating your WPU account",exact:true}).waitFor();
        await page.getByLabel("Given name(s)",{exact:true}).fill("Mobile");
        await page.getByLabel(/Family name/).fill("Applicant");
        await page.getByLabel("Gender",{exact:true}).selectOption("female");
        await page.getByLabel("Country of residence",{exact:true}).selectOption("SG");
        await page.getByLabel("City, town or locality",{exact:true}).fill("Singapore");
        await page.getByLabel("Date of birth (private)",{exact:true}).fill("1990-01-01");
        assert.equal(await page.getByLabel(/Sporting profile/).inputValue(),"public");
        await page.getByLabel(/I confirm I am 18/).check();
        await page.getByLabel(/I agree to the Terms of Membership/).check();
        await page.getByRole("button",{name:"Create account and continue",exact:true}).click();
      }
      await page.getByRole("button",{name:"Submit application",exact:true}).waitFor();
      assert.equal(page.url(),base+app);
      assert.equal(requests,1);
      if(!existing){const response=await context.request.get(base+"/api/passport/sporting-visibility");assert.equal(response.status(),200);assert.equal((await response.json()).public,true); }
      await page.evaluate(async()=>{await document.fonts.ready;});
      const layout=await page.evaluate(()=>{
        const width=innerWidth,documentWidth=document.documentElement.scrollWidth;
        const overflowing=documentWidth>width?[...document.body.querySelectorAll("*")].filter(el=>el.getBoundingClientRect().right>width+1)
          .slice(0,10).map(el=>[el.tagName,el.getAttribute("class"),Math.round(el.getBoundingClientRect().right)]):[];
        return {width,documentWidth,overflowing};
      });
      assert.ok(layout.documentWidth<=layout.width,actor+" application must fit the viewport: "+JSON.stringify(layout));
      await context.close();
    }
  }finally{await browser.close();}
  console.log("One email code led returning desktop and newly registered mobile users to the same application.");
}

