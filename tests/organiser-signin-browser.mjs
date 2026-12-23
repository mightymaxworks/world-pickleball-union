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
      const zh=!existing;
      if(zh)await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
      const label=(en,cn)=>zh?cn:en;
      await page.getByRole("heading",{name:label("Continue with email","使用邮箱继续"),exact:true}).waitFor();
      await page.getByLabel(label("Email address","电子邮箱")).fill(challenge.email);
      await page.getByRole("button",{name:label("Send verification code","发送验证码"),exact:true}).click();
      await page.getByLabel(label("Verification code","验证码")).fill(challenge.code);
      await page.getByRole("button",{name:label("Verify and continue","验证并继续"),exact:true}).click();
      if(!existing){
        await page.getByRole("heading",{name:label("Finish creating your WPU account","完成 WPU 账户创建"),exact:true}).waitFor();
        await page.getByLabel(label("Given name(s)","名"),{exact:true}).fill("Mobile");
        await page.getByRole("textbox",{name:zh?/^姓(?:\s|$)/:/Family name/}).fill("Applicant");
        await page.getByLabel(label("Gender","性别"),{exact:true}).selectOption("female");
        await page.getByLabel(label("Country of residence","居住国家或地区"),{exact:true}).selectOption("SG");
        await page.getByLabel(label("City, town or locality","城市、城镇或地区"),{exact:true}).fill("Singapore");
        await page.getByLabel(label("Date of birth (private)","出生日期（不公开）"),{exact:true}).fill("1990-01-01");
        assert.equal(await page.getByLabel(zh?"运动档案":/Sporting profile/).inputValue(),"public");
        await page.getByLabel(zh?/我确认已年满 18 周岁/:/I confirm I am 18/).check();
        await page.getByLabel(zh?/我同意\s*会员条款/:/I agree to the Terms of Membership/).check();
        await page.getByRole("button",{name:label("Create account and continue","创建账户并继续"),exact:true}).click();
      }
      await page.getByRole("button",{name:label("Submit application","提交申请"),exact:true}).waitFor();
      assert.equal(page.url(),base+app);
      if(zh){assert.equal(await page.getByRole("button",{name:"Submit application",exact:true}).count(),0);await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");await page.getByRole("button",{name:"Submit application",exact:true}).waitFor();}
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

