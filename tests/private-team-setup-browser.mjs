import {switchDivision} from "./division-switcher-helper.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright";

export async function verifyPrivateTeamSetupBrowser(base,event,organiser){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try {
    const width=Number(process.env.WPU_QA_TEAM_WIDTH??390);
    const context=await browser.newContext({viewport:{width,height:850}});
    await context.addCookies([{domain:"localhost",path:"/",name:organiser.split("=")[0],value:organiser.slice(organiser.indexOf("=")+1),secure:true}]);
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(base+"/event-studio?event="+event);
    const setup=page.getByRole("region",{name:"Team event setup",exact:true});
    await setup.getByText(/5 match lines per team tie/).waitFor();
    await setup.getByRole("button",{name:"Change team rules",exact:true}).click();
    await setup.getByLabel("Match lineup preset").selectOption("club");
    await setup.getByLabel("Competition format").selectOption("round-robin");
    await setup.getByText("Teams and seed order · 6 teams",{exact:true}).click();
    await setup.getByRole("button",{name:"Add team",exact:true}).click();
    await setup.getByRole("textbox",{name:"Seed 7",exact:true}).fill("Harbour");
    await setup.getByRole("button",{name:"Move seed 7 up",exact:true}).click();
    assert.equal(await setup.getByRole("textbox",{name:"Seed 6",exact:true}).inputValue(),"Harbour");
    await setup.getByRole("button",{name:"Save private team rules",exact:true}).click();
    await setup.getByText(/3 match lines per team tie/).waitFor();
    await page.reload();
    await setup.getByText(/3 match lines per team tie/).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    await setup.getByRole("button",{name:"Open Teams and check-in",exact:true}).click();
    const teams=page.getByRole("region",{name:"Teams and check-in",exact:true});
    await teams.getByText(/0 of 7 teams checked in/).waitFor();
    await teams.getByRole("heading",{name:"Harbour",exact:true}).waitFor();
    assert.equal(await teams.getByRole("button",{name:"Generate team draw",exact:true}).count(),0);
    if(width===390)await page.getByLabel("View",{exact:true}).selectOption({label:"Overview"});
    else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Overview/}).click();
    await setup.getByRole("button",{name:"Rehearse these rules",exact:true}).click();
    await page.getByText(/Each fixture has 3 matches/).waitFor();
    await page.getByRole("heading",{name:"Round robin",exact:true}).waitFor();
    await page.getByRole("button",{name:"Open tournament draw",exact:true}).click();
    const standings=page.getByRole("table",{name:"Round robin standings"});
    await standings.getByText("Harbour",{exact:false}).waitFor();
    assert.equal(await standings.getByRole("row").count(),8);
    await page.getByRole("button",{name:"Simulate round robin",exact:true}).click();
    await page.getByText(/21 of 21 fixtures verified/).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    console.log("Team presets, saved rules, check-in navigation and same-format rehearsal verified at "+width+" px.");

    await page.goto(base+"/event-studio?event="+event);
    await setup.getByRole("button",{name:"Change team rules",exact:true}).click();
    await setup.getByLabel("Competition format").selectOption("pools-knockout");
    assert.equal(await setup.getByLabel("Number of pools").locator('option[value="4"]').evaluate(option=>option.disabled),true);
    await setup.getByText("Teams and seed order · 7 teams",{exact:true}).click();
    for(let i=8;i<=13;i++){
      await setup.getByRole("button",{name:"Add team",exact:true}).click();
      await setup.getByRole("textbox",{name:"Seed "+i,exact:true}).fill("Fictional Team "+i);
    }
    await setup.getByLabel("Number of pools").selectOption("4");
    await setup.getByLabel("Play a third-place playoff").check();
    await setup.getByLabel("Points for a win").selectOption("4");
    await setup.getByLabel("Points for a loss").selectOption("1");
    await setup.getByLabel("When pool points are tied").selectOption("head-to-head");
    await setup.getByText("9 pool points",{exact:true}).waitFor();
    await setup.getByText("A places first on head-to-head.",{exact:true}).waitFor();
    await setup.getByLabel("When pool points are tied").selectOption("overall-points");
    await setup.getByText("B places first on overall point difference.",{exact:true}).waitFor();
    await setup.getByRole("button",{name:"Save private team rules",exact:true}).click();
    await setup.getByText(/4 pools of 4, 3, 3, 3/).waitFor();
    await page.reload();
    await setup.getByText(/4 pools of 4, 3, 3, 3/).waitFor();
    await setup.getByText("Overall point difference first",{exact:true}).waitFor();
    await setup.getByText("Third-place playoff:",{exact:false}).waitFor();
    await setup.getByRole("button",{name:"Change team rules",exact:true}).click();
    assert.equal(await setup.getByLabel("Play a third-place playoff").isChecked(),true);
    await setup.getByRole("button",{name:"Cancel",exact:true}).click();
    await setup.getByRole("button",{name:"Rehearse these rules",exact:true}).click();
    const practice=page.getByRole("region",{name:"Team tournament rehearsal"});
    await practice.getByRole("button",{name:"Open tournament draw",exact:true}).click();
    const tables=practice.getByRole("table",{name:/Pool [A-D] standings/});
    const sizes=await tables.evaluateAll(items=>items.map(table=>table.querySelectorAll("tbody tr").length));
    assert.deepEqual(sizes.sort(),[3,3,3,4]);
    await practice.getByRole("button",{name:"Simulate pool stage",exact:true}).click();
    await practice.getByRole("button",{name:"Create quarterfinals",exact:true}).click();
    await practice.getByText("Quarterfinals",{exact:true}).first().waitFor();
    await practice.getByText("Third-place playoff",{exact:true}).first().waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    console.log("13 teams saved four pools, reopened with the saved count, and rehearsed the quarterfinal at "+width+" px.");
  } finally {await browser.close();}
}

export async function verifyCaptainBrowser(base,event,auth,invite,fixture,lineup,roster,teamName="Manshi"){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const path=base+"/event-studio/team?event="+event;
    const [name,...tokenParts]=auth.split("="),value=tokenParts.join("=");
    const width=Number(process.env.WPU_QA_TEAM_WIDTH??390);
    const context=await browser.newContext({viewport:{width,height:850}});
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    if(invite){
      await page.goto(path+"#"+new URLSearchParams({team:teamName,invite}));
      await page.getByRole("link",{name:"Sign in",exact:true}).waitFor();
      await page.getByRole("link",{name:"Sign in",exact:true}).click();
      assert.equal(new URL(page.url()).hash,"");
      assert.equal(await page.evaluate(event=>!!sessionStorage.getItem("wpu.team.invite."+event),event),true);
      await context.addCookies([{domain:"localhost",path:"/",name,value,secure:true}]);
      await page.goto(path);
      await page.getByRole("button",{name:"Join "+teamName,exact:true}).click();
      await page.getByRole("status").filter({hasText:"You joined "+teamName+"."}).waitFor();
      assert.equal(await page.evaluate(event=>sessionStorage.getItem("wpu.team.invite."+event),event),null);
    }else{
      await context.addCookies([{domain:"localhost",path:"/",name,value,secure:true}]);
      await page.goto(path);
      await page.getByText(/You’re the captain/).waitFor();
      await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
      await page.getByRole("button",{name:"选择阵容",exact:true}).first().waitFor();
      await page.reload();
      await page.getByRole("button",{name:"选择阵容",exact:true}).first().waitFor();
      await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
      const target=page.getByRole("listitem").filter({has:page.getByRole("heading",{name:"vs "+fixture.teams[1],exact:true})});
      assert.equal(await target.getAttribute("data-lineup-task"),"true");
      const action=target.getByRole("button",{name:"Choose lineup"});
      assert.ok((await action.boundingBox()).height>=44);
      const tie=target.getByRole("button",{name:"vs "+fixture.teams[1],exact:true});
      await tie.waitFor();
      assert.ok((await tie.boundingBox()).height>=44);
      await page.setViewportSize({width:320,height:780});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      assert.ok(await tie.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
      await page.evaluate(()=>document.documentElement.style.fontSize="");
      await page.setViewportSize({width,height:850});
      await tie.focus();await page.keyboard.press("Enter");
      const progress=page.getByRole("progressbar",{name:"Lineup positions selected",exact:true});
      await progress.waitFor();
      assert.equal(await progress.evaluate(el=>el.value),0);
      await page.getByRole("button",{name:"Submit lineup"}).click();
      await page.getByRole("status").filter({hasText:"Fill every player position"}).waitFor();
      await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
      await page.getByRole("button",{name:"提交阵容",exact:true}).waitFor();
      await page.getByRole("status").filter({hasText:/请选择|请为/}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
      await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
      const selects=page.locator("form.es-fields").getByRole("combobox");
      let i=0;
      for(const slot of fixture.slots)for(const id of lineup[slot.id]){
        assert.ok(roster.some(p=>p.id===id));
        await selects.nth(i++).selectOption(String(id));
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
      assert.equal(await progress.evaluate(el=>el.value),i);
      assert.equal(await progress.evaluate(el=>el.max),i);
      await page.getByRole("button",{name:"Submit lineup"}).click();
      await page.getByRole("status").filter({hasText:"Lineup submitted."}).waitFor();
      await page.reload();
      await target.getByRole("button",{name:"Edit lineup"}).waitFor();
    }
    console.log("Captain "+(invite?"invite and re-entry":"lineup submission and reload")+" verified at "+width+" px.");
  }finally{await browser.close();}
}

export async function verifyOrganiserTeamDesk(base,event,auth,fixture,scores){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const width=Number(process.env.WPU_QA_TEAM_WIDTH??390),context=await browser.newContext({viewport:{width,height:850}});
    const [name,...parts]=auth.split("=");
    await context.addCookies([{domain:"localhost",path:"/",name,value:parts.join("="),secure:true}]);
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base+"/event-studio?event="+event);
    const setup=page.getByRole("region",{name:"Team event setup",exact:true});
    await setup.getByRole("button",{name:"Open Teams and check-in"}).click();
    await page.getByRole("button",{name:"Open team draw",exact:true}).click();
    const board=page.getByRole("region",{name:"Private team tournament desk"});
    await board.getByRole("button",{name:"Open "+fixture.teams.join(" vs "),exact:true}).click();
    await board.getByRole("button",{name:"Review lineup lock",exact:true}).click();
    await board.getByRole("button",{name:"Confirm lineup lock",exact:true}).click();
    await board.getByRole("button",{name:"Allocate courts",exact:true}).click();
    for(const [i,[a,b]] of scores.entries()){
      const row=board.locator("ol.es-team-list > li").nth(i);
      await row.getByRole("button",{name:"Start match",exact:true}).click();
      await row.getByRole("button",{name:"Enter score",exact:true}).click();
      const points=row.getByRole("spinbutton");
      await points.nth(0).fill(String(a));
      await points.nth(1).fill(String(b));
      await row.getByRole("button",{name:"Save score",exact:true}).click();
      assert.ok(fixture.slots[i]);
    }
    await board.getByRole("button",{name:"Verify tie result",exact:true}).click();
    await board.getByText("Result verified.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
    console.log("Organiser lineup lock, court assignment, score entry and tie verification verified at "+width+" px.");
  }finally{await browser.close();}
}

export async function verifyTeamCorrectionBrowser(base,event,auth){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const width=Number(process.env.WPU_QA_TEAM_WIDTH??390),context=await browser.newContext({viewport:{width,height:850}});
    const [name,...parts]=auth.split("=");
    await context.addCookies([{domain:"localhost",path:"/",name,value:parts.join("="),secure:true}]);
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("region",{name:"Team event setup",exact:true}).getByRole("button",{name:"Open Teams and check-in"}).click();
    await page.getByRole("button",{name:"Open team draw",exact:true}).click();
    const board=page.getByRole("region",{name:"Private team tournament desk"});
    await board.getByText("Previous rounds",{exact:true}).click();
    await board.getByRole("button",{name:"Manshi vs River",exact:true}).click();
    const first=board.locator("ol.es-team-list > li").first();
    await first.getByRole("button",{name:"Propose score correction",exact:true}).click();
    await first.getByRole("spinbutton").nth(0).fill("0");
    await first.getByRole("spinbutton").nth(1).fill("11");
    await first.getByLabel("Correction reason").fill("Checked scorecard");
    await first.getByRole("button",{name:"Save correction",exact:true}).click();
    await board.getByRole("heading",{name:"Current draw",exact:true}).waitFor();
    await board.getByRole("heading",{name:"Proposed draw",exact:true}).waitFor();
    await board.getByText("Manshi vs Metro",{exact:true}).waitFor();
    await board.getByText("River vs Metro",{exact:true}).waitFor();
    await board.getByLabel("Review note").fill("Confirmed before kickoff");
    await board.getByRole("button",{name:"Accept correction",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Correction accepted."}).waitFor();
    console.log("Draw-changing correction preview and confirmation verified at "+width+" px.");
  }finally{await browser.close();}
}

// Only the synthetic whole-event launcher calls this. It proves that an
// organiser can finish and publish a verified team division from Overview.
export async function verifyTeamOverviewPublication({base,event,auth,division,champion,width=390,corrected=false}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width,height:900}});
    const split=auth.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:auth.slice(0,split),value:auth.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event.id);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    const nav=page.getByRole("navigation",{name:"Tournament progress"});
    const view=page.getByLabel("View",{exact:true});
    if(width<640)await view.selectOption("home");
    else await nav.getByRole("button",{name:/^Overview/}).click();
    await switchDivision(page,{id:division.id});
    const desk=page.getByRole("region",{name:"Private team tournament desk"});
    const publication=desk.getByRole("region",{name:"Team result publication"});
    const podium=publication.getByRole("region",{name:"Provisional podium",exact:true});
    await podium.getByText(champion,{exact:true}).waitFor();
    assert.equal(await podium.locator('[data-place="1"] .wp-podium-team > strong').innerText(),champion);
    assert.equal(await podium.locator('[data-place="2"]').count(),1,"A verified knockout final names a runner-up");
    assert.equal(await podium.locator('[data-place="3"]').count(),0,"No invented bronze");
    assert.ok(await podium.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
    await publication.getByRole("button",{name:corrected?"Review corrected results":"Review team results",exact:true}).click();
    await publication.getByRole("button",{name:"Confirm publication",exact:true}).click();
    const verified=publication.getByRole("region",{name:"Final placings",exact:true});
    await verified.waitFor();
    assert.equal(await verified.locator('[data-place="1"] .wp-podium-team > strong').innerText(),champion);
    if(width<640)assert.equal(await view.inputValue(),"home");
    else assert.match(await nav.locator("[aria-current=page]").innerText(),/^Overview/);
    const spectator=await browser.newPage({viewport:{width,height:900}});
    const eventPath="/events/"+event.slug;
    const resultsPath=eventPath+"/results/"+division.id;
    await spectator.goto(base+eventPath);
    const resultLink=spectator.locator('#event-divisions').getByRole("link",{name:"View verified results",exact:true}).and(spectator.locator('a[href="'+resultsPath+'"]'));
    await resultLink.press("Enter");
    await spectator.waitForURL(base+resultsPath);
    const publicPodium=spectator.getByRole("region",{name:"Final placings",exact:true});
    await publicPodium.waitFor();
    assert.equal(await publicPodium.locator('[data-place="1"] .wp-podium-team > strong').innerText(),champion);
    assert.equal(await publicPodium.locator('[data-place="2"] .wp-podium-team > strong').innerText(),await verified.locator('[data-place="2"] .wp-podium-team > strong').innerText());
    assert.equal(await publicPodium.locator(".wp-podium-roster").count(),0,"Public podium does not disclose private team rosters");
    assert.equal(await publicPodium.locator('.wp-podium-team-mark[aria-hidden="true"] svg').count(),2,"Public team podium uses illustrated crests, not player portraits");
    assert.equal(await publicPodium.locator("img").count(),0);
    const share=spectator.getByRole("region",{name:"Share verified results"});
    await share.getByRole("button",{name:"Create podium image",exact:true}).click();
    await share.getByRole("status").filter({hasText:"Your podium image is ready to download."}).waitFor();
    const image=share.getByRole("img",{name:/^Verified podium image for /});
    await image.waitFor();
    assert.match(await image.getAttribute("src"),/^data:image\/png;base64,/);
    const download=share.getByRole("link",{name:"Download image",exact:true});
    assert.equal(await download.getAttribute("download"),"verified-podium.png");
    assert.equal(await download.getAttribute("href"),await image.getAttribute("src"));
    await spectator.getByRole("link",{name:/Back to event/}).press("Enter");
    await spectator.waitForURL(base+eventPath);
    console.log("Verified team Overview and signed-out exact results, illustrated podium and share PNG on "+width+"px.");
  }finally{await browser.close();}
}



