import {chromium} from "playwright";
import assert from "node:assert/strict";
import {beginChampionship,commandChampionship} from "../src/lib/rehearsal/championship-drill.ts";
import {rehearsalControl} from "../src/lib/rehearsal/championship-language.ts";
const base=process.env.WPU_REHEARSAL_BASE??"http://127.0.0.1:3210";
const browser=await chromium.launch({headless:true});
const english=/\b(Entries|Courts|Draw and scoring|Results|Court|Team|Player|Group|Practice|Before|After|Match day|Clean run|Disrupted run|In play)\b/;
async function assertChinese(page){
 const ui=page.locator(".champ");assert.doesNotMatch(await ui.innerText(),english);
 assert.equal(await page.locator("main.es").getAttribute("lang"),"zh-Hans");
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"rehearsal page overflows");
}
try{for(const [width,drill] of [[390,"championship"],[1440,"championship"],[320,"match-day"]]){
 const page=await browser.newPage({viewport:{width,height:850}});
 const url=base+"/event-studio/"+(drill==="championship"?"championship-rehearsal":"match-day-test-cup")+"?lang=zh-Hans";
 await page.goto(url,{waitUntil:"domcontentloaded"});
 await page.getByLabel("语言",{exact:true}).waitFor();
 await page.getByRole("button",{name:drill==="championship"?"开始异常情况演练":"开始比赛日测试杯",exact:true}).click();
 let state=beginChampionship("disrupted",drill),steps=0;
 while(state.step!=="complete"){
  const control=rehearsalControl("zh-Hans",state.step,drill);
  const button=page.getByRole("button",{name:control.label,exact:true});
  await button.waitFor({timeout:30000});
  await assertChinese(page);
  if(steps===1){
   await page.getByLabel("语言",{exact:true}).selectOption("en");
   await page.getByRole("button",{name:rehearsalControl("en",state.step,drill).label,exact:true}).waitFor();
   await page.getByLabel("Language",{exact:true}).selectOption("zh-Hans");
   await button.waitFor();
  }
  await button.click();const next=commandChampionship(state,{type:state.step});assert.ok("value" in next,JSON.stringify(next));state=next.value;steps++;
 }
 await page.getByRole("button",{name:"导出演练赛果",exact:true}).waitFor();
 await assertChinese(page);
 await page.getByRole("button",{name:"演练护照",exact:true}).click();await assertChinese(page);
 if(drill==="championship"){await page.getByRole("button",{name:"演练排名",exact:true}).click();await assertChinese(page);}
 await page.getByText("查看完整球场赛程",{exact:true}).click();await assertChinese(page);
 await page.getByText("查看演练记录",{exact:true}).click();await assertChinese(page);
 await page.reload();await page.getByRole("button",{name:"导出演练赛果",exact:true}).waitFor();await assertChinese(page);
 console.log("Mandarin "+drill+" "+width+"px: "+steps+" steps, language switch, resume, public practice results and no English UI terms.");
 await page.close();
}}finally{await browser.close();}
