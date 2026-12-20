import {divisionSwitcher,selectedDivision,switchDivision} from "./division-switcher-helper.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";

// Measure the working surface itself, not a fixed page scroll position that
// depends on event status, title length or the required launch checklist.
async function verifyCompactCourtBoard(page,board,width){
  const header=board.locator(".es-shared-board-head");
  const cards=board.getByRole("region",{name:"Court cards",exact:true});
  const lane=cards.locator(".manshi-board-court").first();
  await lane.waitFor();
  assert.equal(await board.getByRole("heading",{name:"Court board",exact:true}).count(),1);
  const filters=cards.getByRole("group",{name:"Court card filters",exact:true});
  await filters.getByRole("combobox",{name:"Event day",exact:true}).waitFor();
  await filters.getByRole("combobox",{name:"Court",exact:true}).waitFor();
  const metrics=await board.evaluate(el=>{
    const header=el.querySelector(".es-shared-board-head").getBoundingClientRect(),lane=el.querySelector(".manshi-board-court").getBoundingClientRect();
    const targets=[...el.querySelectorAll(".es-court-presentation button,.manshi-board-tools button,.manshi-board-tools select,.manshi-board-tools summary")].filter(e=>e.getClientRects().length);
    return {laneDocumentY:Math.round(lane.top+scrollY),laneFromHeader:Math.round(lane.top-header.top),smallest:Math.min(...targets.map(e=>e.getBoundingClientRect().height)),allTargetsInside:targets.every(e=>{const b=e.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1;})};
  });
  assert.ok(metrics.smallest>=44,"Board navigation targets are at least 44px");
  assert.ok(metrics.allTargetsInside,"Board toolbar must fit at "+width+"px");
  assert.ok(metrics.laneFromHeader<=(width>=1000?360:650),"Court lanes should sit directly under the compact board controls: "+JSON.stringify(metrics));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.ok(await header.getByRole("button",{name:"Detailed timeline",exact:true}).isVisible());
  console.log("Compact court board "+width+"px: "+JSON.stringify(metrics));
}

async function verifyCourtActivityPresentation(cards,description){
  const lanes=await cards.locator(".manshi-board-court").evaluateAll(elements=>elements.map(lane=>{
    const laneBox=lane.getBoundingClientRect();
    const bookings=[...lane.querySelectorAll(".manshi-board-match")];
    const geometry=bookings.map(el=>{
      const b=el.getBoundingClientRect();
      const status=el.querySelector(".wp-court-status"),code=el.querySelector(".wp-court-code"),action=el.querySelector(".wp-court-action");
      return {state:el.dataset.matchState,status:status?.textContent,code:code?.textContent,action:action?.textContent,
        separated:el.dataset.matchStatus===status?.textContent&&status?.dataset.matchStatus===status?.textContent&&el.dataset.courtStatus===undefined&&status?.dataset.courtStatus===undefined,
        target:b.height>=48&&b.width>=48,fit:el.scrollWidth<=el.clientWidth+1&&b.left>=laneBox.left-1&&b.right<=laneBox.right+1,
        labels:[status,code,action].every(node=>{if(!node)return false;const x=node.getBoundingClientRect();return x.width>0&&x.height>0&&x.left>=b.left-1&&x.right<=b.right+1;})};
    });
    return {courtStatusCount:lane.querySelectorAll("[data-court-status]").length,status:lane.querySelector("header .wp-court-status")?.textContent,summary:lane.querySelector("[data-court-activity]")?.textContent,fit:lane.scrollWidth<=lane.clientWidth+1,geometry};
  }));
  assert.ok(lanes.length>0&&lanes.some(lane=>lane.geometry.length>0),description+": booked court visible");
  for(const lane of lanes){
    assert.ok(lane.courtStatusCount===1&&lane.status&&lane.summary&&lane.fit,description+": readable activity header "+JSON.stringify(lane));
    for(const match of lane.geometry){
      assert.ok(match.separated&&match.target&&match.fit&&match.labels&&match.code&&match.action,description+": readable direct booking "+JSON.stringify(match));
      assert.ok(["Scheduled","In play","Finished","Awaiting score","Awaiting verification"].includes(match.status),description+": explicit sporting status");
      if(match.state==="In play")assert.equal(match.status,"In play");
      if(match.state==="Finished")assert.ok(["Finished","Awaiting verification"].includes(match.status));
    }
  }
  console.log("V3 court activity: "+description+"; explicit states, match codes and 48px direct targets fit");
}

export async function verifyHarbourStudio({cookie,base,event,team,singles,doubles,first,teams}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    page.setDefaultTimeout(14000);
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("button",{name:"Open team desk",exact:true}).click();
    await page.getByRole("region",{name:"Team event setup"}).waitFor();
    await divisionSwitcher(page).waitFor();
    assert.equal(await divisionSwitcher(page).getByRole("combobox").count(),0);
    assert.equal(await selectedDivision(page),team.id);
    assert.equal(await page.getByText("Team divisions aren’t available in the Live desk yet.",{exact:true}).count(),0);
    const view=page.getByLabel("View",{exact:true});
    await view.selectOption("entries");
    await page.getByRole("region",{name:"Teams and check-in"}).waitFor();
    const switcher=page.getByRole("region",{name:"Switch division",exact:true});
    const quick=switcher.getByRole("group",{name:"Quick division switch"});
    const doublesButton=quick.getByRole("button",{name:doubles.name,exact:true});
    const teamButton=quick.getByRole("button",{name:team.name,exact:true});
    assert.ok((await doublesButton.boundingBox()).height>=44,"Touch target is at least 44px");
    await doublesButton.click();
    await page.getByRole("region",{name:"Teams and check-in"}).waitFor({state:"detached"});
    assert.equal(await selectedDivision(page),doubles.id);
    assert.equal(await doublesButton.getAttribute("aria-pressed"),"true");
    assert.equal(await view.inputValue(),"entries");
    await teamButton.click();
    assert.equal(await selectedDivision(page),team.id);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await view.selectOption("home");
    const teamDesk=page.getByRole("region",{name:"Private team tournament desk"});
    await teamDesk.getByRole("button",{name:"Open "+teams.join(" vs "),exact:true}).click();
    await teamDesk.getByRole("heading",{name:teams.join(" vs "),exact:true}).waitFor();
    assert.equal(await view.inputValue(),"home","The organiser can open a team tie without leaving Overview");
    assert.ok(await teamDesk.getByRole("button",{name:"Start match",exact:true}).count()>0);
    await teamDesk.getByRole("button",{name:"Back to team ties",exact:true}).click();
    await view.selectOption("draw");
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    assert.equal(await selectedDivision(page),team.id);
    await switchDivision(page,{id:singles.id});
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor({state:"detached"});
    await view.selectOption("courts");
    await switcher.waitFor({state:"detached"});
    const timeline=page.getByRole("region",{name:"All division courts",exact:true});
    const court=timeline.getByRole("combobox",{name:"Court",exact:true});
    await court.selectOption("Court "+first.court);
    const cards=timeline.getByRole("region",{name:"Court cards",exact:true});
    await cards.waitFor();
    const explorationWrites=[];
    const observeWrites=req=>{if(req.method()==="POST"&&req.url().includes("/api/event-studio/"))explorationWrites.push(req.url());};
    page.on("request",observeWrites);
    await verifyCompactCourtBoard(page,timeline,390);
    await verifyCourtActivityPresentation(cards,"390px");
    await page.setViewportSize({width:320,height:800});
    await verifyCompactCourtBoard(page,timeline,320);
    await verifyCourtActivityPresentation(cards,"320px");
    await page.evaluate(()=>document.documentElement.style.fontSize="200%");
    const toolbar=cards.getByRole("group",{name:"Court card filters",exact:true});
    const zoomed=await toolbar.evaluate(el=>({fits:el.scrollWidth<=el.clientWidth+1,targets:[...el.querySelectorAll("button,select,summary")].filter(e=>e.getClientRects().length).every(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>=44&&b.right<=innerWidth+1&&b.left>=-1;})}));
    assert.ok(zoomed.fits&&zoomed.targets,"Enlarged-text court toolbar reflows: "+JSON.stringify(zoomed));
    await verifyCourtActivityPresentation(cards,"320px with 200% text");
    await page.evaluate(()=>document.documentElement.style.fontSize="");
    for(const width of [768,1280]){
      await page.setViewportSize({width,height:900});
      await verifyCourtActivityPresentation(cards,width+"px");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    }
    await page.setViewportSize({width:390,height:850});
    const cardLane=cards.getByRole("article",{name:"Court "+first.court,exact:true});
    const booking=cardLane.locator('.manshi-board-match[data-match-state="Upcoming"]').filter({hasText:team.name}).first();
    assert.equal(await booking.locator(".wp-court-status").innerText(),"Scheduled");
    assert.match(await booking.locator(".wp-court-action").innerText(),/Open match/);
    assert.equal(await booking.evaluate(el=>[...el.parentElement.querySelectorAll("button")].filter(b=>b!==el&&/^(Open match|Review match|Verify score)$/.test(b.textContent.trim())).length),0,"Directly actionable booking has no duplicate match-opening button");
    await booking.click();
    const cardDetails=page.getByRole("dialog",{name:"Team match",exact:true});
    await cardDetails.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    for(const name of teams)assert.ok((await cardDetails.innerText()).includes(name));
    await cardDetails.getByRole("button",{name:"Delay team match",exact:true}).waitFor();
    await cardDetails.getByText("Match options",{exact:true}).click();
    await cardDetails.getByRole("button",{name:"Copy match code",exact:true}).waitFor();
    assert.equal(await cards.getByRole("button",{name:/Review (whole event|suggested schedule)/}).count(),0,"Historical Harbour does not acquire suggestion access");
    await cardDetails.getByRole("button",{name:"Close",exact:true}).click();
    await timeline.getByRole("button",{name:"Detailed timeline",exact:true}).click();
    assert.equal(await court.inputValue(),"Court "+first.court);
    const lane=timeline.getByRole("article",{name:"Court "+first.court,exact:true});
    await lane.locator("[data-court-activity]").waitFor();
    assert.ok((await lane.locator("[data-court-activity]").innerText()).length>0);
    assert.deepEqual(explorationWrites,[],"Viewing court states, opening a match and switching presentation cannot write tournament records");
    page.off("request",observeWrites);
    await lane.locator("details").filter({has:page.getByText(team.name,{exact:true})}).first().locator("summary").click();
    const teamRow=lane.locator("li.es-timeline-match").filter({has:page.getByText(team.name,{exact:true})}).first();
    await teamRow.getByText(team.name,{exact:true}).waitFor();
    for(const name of teams)assert.ok((await teamRow.innerText()).includes(name));
    await lane.getByText(singles.name,{exact:true}).first().waitFor();
    await teamRow.getByRole("button",{name:"Delay team match",exact:true}).click();
    const review=page.getByRole("dialog");
    await review.getByText("Other bookings stay put.",{exact:false}).waitFor();
    await review.getByRole("button",{name:"Custom",exact:true}).click();
    await review.getByLabel("Delay in minutes",{exact:true}).fill("120");
    await review.getByRole("button",{name:"Preview delay",exact:true}).click();
    await review.getByText("Nothing has changed yet.",{exact:false}).waitFor();
    await review.getByRole("button",{name:"Close",exact:true}).click();
    const beforeCourt=await court.inputValue();
    await teamRow.getByRole("button",{name:/^Manage /}).click();
    const matchPanel=page.getByRole("dialog",{name:"Team match",exact:true});
    const matchDesk=matchPanel.getByRole("region",{name:"Private team tournament desk"});
    await matchDesk.getByRole("heading",{name:teams.join(" vs "),exact:true}).waitFor();
    assert.equal(await matchDesk.getByRole("button",{name:"Start match",exact:true}).count(),1,"Court panel focuses the selected line");
    await matchDesk.getByRole("button",{name:"Show all matches in this tie",exact:true}).click();
    assert.ok(await matchDesk.getByRole("button",{name:"Start match",exact:true}).count()>1);
    await matchDesk.getByRole("button",{name:"Show selected match only",exact:true}).click();
    assert.equal(await matchDesk.getByRole("button",{name:"Start match",exact:true}).count(),1);
    assert.ok(await matchPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
    await matchPanel.getByRole("button",{name:"Close",exact:true}).click();
    await matchPanel.waitFor({state:"detached"});
    assert.equal(await view.inputValue(),"courts");
    assert.equal(await court.inputValue(),beforeCourt);
    await teamRow.getByRole("button",{name:"Open division",exact:true}).click();
    await page.getByRole("region",{name:"Private team tournament desk"}).waitFor();
    assert.equal(await selectedDivision(page),team.id);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Harbour mobile: one division selector across Prepare and Live, no false rehearsal label, shared court timeline and a team delay preview.");
  }finally{await browser.close();}
}

// This runs in the synthetic Harbour closeout only, after confirmed recovery.
// The organiser starts and scores an actual line without navigating away from
// the court board; server-side checks still run with the same revision guards.
export async function verifyTeamCourtScoring({cookie,base,event,team,first,teams,beforeScore,next,width=1440}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(18000);
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    const nav=page.getByRole("navigation",{name:"Tournament progress"});
    if(width<640)await page.getByLabel("View",{exact:true}).selectOption("courts");
    else await nav.getByRole("button",{name:/^(Courts|Court board|Schedule)/}).click();
    const board=page.getByRole("region",{name:"All division courts",exact:true});
    await board.getByRole("region",{name:"Court cards",exact:true}).waitFor();
    await verifyCompactCourtBoard(page,board,width);
    const court=board.getByRole("combobox",{name:"Court",exact:true});
    const courtValue="Court "+first.court;
    await court.selectOption(courtValue);
    const lane=board.getByRole("article",{name:courtValue,exact:true});
    const time=Math.floor(first.start/60).toString().padStart(2,"0")+":"+String(first.start%60).padStart(2,"0");
    const row=lane.locator('.manshi-board-slot[data-time="'+time+'"]').filter({has:page.getByText(team.name,{exact:true})});
    await row.locator(".manshi-board-match").click();
    const panel=page.getByRole("dialog",{name:"Team match",exact:true});
    const desk=panel.getByRole("region",{name:"Private team tournament desk"});
    await desk.getByRole("heading",{name:teams.join(" vs "),exact:true}).waitFor();
    await desk.getByRole("button",{name:"Start match",exact:true}).click();
    await panel.getByRole("status").filter({hasText:"Match started."}).waitFor();
    await beforeScore();
    const inputs=desk.getByRole("group",{name:"Game 1",exact:true}).getByRole("spinbutton");
    await inputs.nth(0).fill("11");
    await inputs.nth(1).fill("8");
    if(next){
      const rapid=desk.getByRole("button",{name:"Save & next",exact:true});
      await rapid.waitFor();
      const target=await rapid.evaluate(el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width,minHeight:getComputedStyle(el).minHeight}));
    assert.ok(target.height>=44&&target.width>=44,"Rapid scoring target: "+JSON.stringify(target));
    console.log("Rapid scoring mobile target: "+JSON.stringify(target));
      assert.match(await desk.locator("#es-next-score-match").innerText(),new RegExp(next.divisionName));
      // Invalid result must stay in this panel and must not advance.
      await inputs.nth(0).fill("3");
      await rapid.click();
      await desk.getByRole("alert").waitFor();
      await inputs.nth(0).fill("11");
      const writes=[];
      page.on("request",req=>{if(req.method()==="POST"&&req.url().includes("/api/event-studio/"))writes.push(req.postDataJSON());});
      await rapid.click();
      const following=page.getByRole("dialog",{name:"Enter score",exact:true});
      await following.getByText(next.divisionName,{exact:false}).first().waitFor();
      assert.match(await following.innerText(),new RegExp(next.time));
      await following.getByRole("status").filter({hasText:"Score saved ·"}).waitFor();
      const nextScores=following.getByRole("group",{name:"Game 1",exact:true}).getByRole("spinbutton");
      assert.equal(await nextScores.nth(0).inputValue(),"");
      assert.equal(await nextScores.nth(1).inputValue(),"");
      assert.deepEqual(writes.map(w=>w.action),["score"],"Exactly one explicit score, no automatic next-match write");
      await following.getByRole("button",{name:"Close",exact:true}).click();
    }else{
      await desk.getByRole("button",{name:"Save score",exact:true}).click();
      await panel.getByRole("status").filter({hasText:"Score saved."}).waitFor();
      await desk.getByText(/won/, {exact:false}).first().waitFor();
      await panel.getByRole("button",{name:"Close",exact:true}).click();
    }
    await panel.waitFor({state:"detached"});
    await board.waitFor();
    assert.equal(await court.inputValue(),courtValue);
    const finished=row.locator('.manshi-board-match[data-match-state="Finished"]');
    await finished.waitFor({state:"attached"});
    assert.equal(await finished.locator(".wp-court-status").innerText(),"Finished");
    assert.match(await finished.locator(".wp-court-action").innerText(),/Review match/);
    await finished.click();
    const reopened=page.getByRole("dialog",{name:"Team match",exact:true});
    await reopened.getByText(/won/, {exact:false}).first().waitFor();
    assert.match(await reopened.innerText(),/11\s*[–—-]\s*8/);
    assert.ok(await reopened.getByRole("button",{name:"Correct score",exact:true}).count()>0);
    await reopened.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    console.log("Team match scored from shared court board at "+width+"px; "+(next?"Save & next crossed into "+next.divisionName+" without writing its scores; ":"")+"board retained court filter and refreshed the finished match.");
  }finally{await browser.close();}
}


// A real isolated individual score; only the announced next booking is opened.
export async function verifyIndividualRapidScoring({base,cookie,event,source,next}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    page.setDefaultTimeout(18000);
    const split=cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
    await page.goto(base+"/event-studio?event="+event);
    await page.getByRole("button",{name:"Event day",exact:true}).click();
    await page.getByLabel("View",{exact:true}).selectOption("courts");
    const board=page.getByRole("region",{name:"All division courts"});
    const cards=board.getByRole("region",{name:"Court cards"});
    await cards.getByLabel("Event day").selectOption(source.day);
    const court=cards.getByRole("combobox",{name:"Court",exact:true});
    await court.selectOption({label:source.court});
    const lane=cards.getByRole("article",{name:source.court,exact:true});
    await lane.locator('.manshi-board-slot[data-time="'+source.time+'"] .manshi-board-match').filter({hasText:source.divisionName}).click();
    const desk=page.getByRole("dialog",{name:"Enter score",exact:true});
    await desk.waitFor();
    const startingViewport=page.viewportSize();
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:780});
      const sides=desk.locator(".es-matchup-side");
      assert.equal(await sides.count(),2);
      assert.ok(await sides.first().innerText());
      assert.ok(await sides.last().innerText());
      const geometry=await desk.evaluate(el=>{
        const side=[...el.querySelectorAll(".es-matchup-side")].map(n=>({
          width:n.clientWidth,scroll:n.scrollWidth,box:n.getBoundingClientRect().toJSON()
        }));
        const controls=[...el.querySelectorAll(".es-match-actions button,.es-run-score>.es-reg-actions button")].map(n=>{
          const box=n.getBoundingClientRect();return {width:box.width,height:box.height,label:n.textContent};
        });
        return {panelWidth:el.clientWidth,panelScroll:el.scrollWidth,panelRight:el.getBoundingClientRect().right,viewport:innerWidth,side,controls};
      });
      assert.ok(geometry.panelScroll<=geometry.panelWidth+1&&geometry.panelRight<=geometry.viewport+1,JSON.stringify(geometry));
      assert.ok(geometry.side.every(s=>s.width+1>=s.scroll),JSON.stringify(geometry.side));
      assert.ok(geometry.controls.length>0&&geometry.controls.every(c=>c.height>=47&&c.width>=47),JSON.stringify(geometry.controls));
      if(width<=640)assert.ok(geometry.side[1].box.top>=geometry.side[0].box.bottom,"Player names stack on phones");
      else assert.ok(geometry.side[1].box.left>=geometry.side[0].box.right,"Sides face each other on desktop");
      console.log("Match desk visual and target acceptance "+width+"px");
    }
    await page.setViewportSize(startingViewport);
    const input=desk.getByRole("group",{name:"Game 1",exact:true}).getByRole("spinbutton");
    await input.nth(0).fill("11");await input.nth(1).fill("8");
    const rapid=desk.getByRole("button",{name:"Save & next",exact:true});
    assert.match(await desk.locator("#es-next-score-match").innerText(),new RegExp(next.time));
    assert.ok((await rapid.boundingBox()).height>=44);
    const writes=[];
    page.on("request",req=>{if(req.method()==="POST"&&req.url().includes("/api/event-studio/"))writes.push(req.postDataJSON());});
    await rapid.click();
    const following=page.getByRole("dialog",{name:next.team?"Team match":"Enter score",exact:true});
    await following.getByText(next.divisionName,{exact:false}).first().waitFor();
    await (next.team?following:following.locator(".es-connected-surface").first()).getByText(next.time,{exact:false}).first().waitFor();
    assert.deepEqual(writes.map(w=>w.action),["score"]);
    await following.getByRole("status").filter({hasText:"Score saved ·"}).waitFor();
    if(next.team)await following.getByRole("button",{name:"Start match",exact:true}).waitFor();
    else{
      const nextInput=following.getByRole("group",{name:"Game 1",exact:true}).getByRole("spinbutton");
      assert.equal(await nextInput.nth(0).inputValue(),"");assert.equal(await nextInput.nth(1).inputValue(),"");
    }
    await page.setViewportSize({width:320,height:780});
    assert.ok(await following.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
    await following.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await court.evaluate(el=>el.selectedOptions[0].text),source.court);
    assert.equal(await cards.getByLabel("Event day").inputValue(),source.day);
    console.log("Mobile individual Save & next retained court/day and opened "+next.divisionName+" without writing it.");
  }finally{await browser.close();}
}
