import assert from "node:assert/strict";

export async function verifyCourtCallRehearsal(browser,base){
  for(const width of [320,390,1440]){
    const page=await browser.newPage({viewport:{width,height:850}});
    await page.addInitScript(()=>{
      // Deterministic speech adapter: tests queue, locale and callbacks, not
      // whether a physical speaker emits audible sound.
      window.__courtCalls=[];
      let timer;
      Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{
        getVoices:()=>[{lang:"en-US"},{lang:"zh-CN"}],
        speak(u){window.__courtCalls.push({text:u.text,lang:u.lang});timer=setTimeout(()=>u.onend?.(),60);},
        cancel(){clearTimeout(timer);}
      }});
      Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:class{constructor(text){this.text=text;}}});
    });
    try{
      const path="/event-studio/court-calls/rehearsal";
      await page.goto(base+path+"?lang=en");
      await page.getByRole("heading",{name:"Court announcements rehearsal"}).waitFor();
      const panel=page.locator(".wp-calls");
      assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,"No horizontal overflow at "+width);
      await page.getByLabel("Announcement language",{exact:true}).selectOption("both");
      await page.getByRole("button",{name:"Start automatic rehearsal",exact:true}).click();
      const call=(code)=>page.locator('[data-call-code="'+code+'"][data-call-result="spoken"]');
      await call("DEMO-02").waitFor();
      assert.deepEqual(await page.evaluate(()=>window.__courtCalls.map(x=>x.lang)),["en-US","zh-CN"]);
      for(let i=0;i<3;i++)await page.getByRole("button",{name:"Advance 10 minutes"}).click();
      assert.equal(await call("DEMO-03").count(),0);
      await page.getByRole("button",{name:"Finish fictional match on Court 1"}).click();
      assert.equal(await call("DEMO-03").count(),0);
      await page.getByRole("button",{name:"Advance 10 minutes"}).click();
      await call("DEMO-03").waitFor();
      assert.deepEqual(await page.evaluate(()=>window.__courtCalls.map(x=>x.lang)),["en-US","zh-CN","en-US","zh-CN"]);
      await page.getByRole("button",{name:"Pause",exact:true}).click();
      await page.getByRole("button",{name:"Start automatic rehearsal",exact:true}).click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>window.__courtCalls.length),4,"No automatic replay");
      await page.getByLabel("Display language",{exact:true}).selectOption("zh-Hans");
      await page.getByRole("heading",{name:"场地广播演练"}).waitFor();
      assert.equal(await page.locator("main.wp-calls").getAttribute("lang"),"zh-Hans");
      assert.equal(await page.getByText("Start automatic rehearsal",{exact:true}).count(),0);
      assert.equal(await page.locator(".wpu-platform-credit").count(),1);
      assert.doesNotMatch(await page.locator(".wpu-platform-credit").innerText(),/All Rights Reserved/);
      assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,"Mandarin fits "+width);
      await page.getByLabel("播放语音",{exact:true}).selectOption("visual");
      await page.getByRole("button",{name:"开始自动演练"}).click();
      await page.locator('[data-call-code="DEMO-02"][data-call-result="visual-only"]').waitFor();
      assert.equal(await page.evaluate(()=>window.__courtCalls.length),0);
    }finally{await page.close();}
  }
  console.log("Fictional court call rehearsal: 320px, 390px, 1440px, English/Mandarin, bilingual speech callbacks, availability, rest, duplicate prevention and visual-only mode verified.");
}
