import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";

const base="http://localhost:"+(process.env.WPU_SOLO_PORT??3100);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const stateRequests=[];
  page.on("request",request=>{
    const url=new URL(request.url());
    if(url.pathname.startsWith("/api")||request.method()!=="GET")stateRequests.push(url.pathname);
  });
  const button=name=>page.getByRole("button",{name,exact:true});
  const tap=name=>button(name).tap({timeout:8000});
  const path="/event-studio/match-day-test-cup";
  assert.equal((await page.goto(base+path)).status(),200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex, nofollow");
  for(const label of ["Start Match Day Test Cup","Lock practice entries","Generate two-day schedule","Start a match and log a 15-minute overrun","Preview court recovery"])await tap(label);
  const preview=page.getByRole("region",{name:"Court recovery preview"});
  await preview.getByText(/No changes applied yet/).waitFor({timeout:8000});
  await tap("Apply to rehearsal schedule");
  await page.getByRole("heading",{name:"Player’s revised booking"}).waitFor();
  await page.reload();
  for(const label of ["Simulate all pool matches","Lock qualifiers and seed knockout","Simulate remaining matches","Verify results","Publish practice results"])await tap(label);
  const edition=number=>page.getByRole("heading",{name:"Published practice edition "+number});
  await edition(1).waitFor({timeout:8000});
  await tap("Correct the doubles final");
  await edition(1).waitFor({timeout:8000});
  await tap("Verify and republish correction");
  await edition(2).waitFor({timeout:8000});
  await tap("Practice Passport");
  await page.getByText("Practice placements only. No ranking points are awarded.",{exact:true}).waitFor();
  for(const [label,extension] of [["Export practice results","csv"],["Export practice audit","json"]]){
    const pending=page.waitForEvent("download");await tap(label);const download=await pending;
    assert.equal(download.suggestedFilename(),"wpu-practice-match-day."+extension);
    if(extension==="json"){
      const audit=JSON.parse(await readFile(await download.path(),"utf8"));
      assert.equal(audit.practiceOnly,true);assert.equal(audit.edition.number,2);
    }
  }
  assert.deepEqual(stateRequests,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  const another=await browser.newPage();
  await another.goto(base+path);
  await another.getByRole("button",{name:"Start Match Day Test Cup",exact:true}).waitFor();
  console.log("Match Day Test Cup passed on phone touch viewport: no sign-in, delay preview, resume, republish, practice Passport, downloads and zero state requests.");
}finally{await browser.close();}
