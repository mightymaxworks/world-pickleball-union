import assert from "node:assert/strict";
import { chromium } from "playwright";

async function view(base,event,auth,path,step,timezoneId="UTC",live=false){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const width=Number(process.env.WPU_QA_TEAM_WIDTH??390);
    const context=await browser.newContext({viewport:{width,height:850},timezoneId});
    const [name,...token]=auth.split("=");
    await context.addCookies([{domain:"localhost",path:"/",name,value:token.join("="),secure:true}]);
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base+path+"?"+new URLSearchParams({event,...(live?{step:"live"}:{})}));
    await step(page);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
  }finally{await browser.close();}
}
async function organiserDraw(page,teams){
  await page.getByRole("button",{name:"Open Teams and check-in",exact:true}).click();
  await page.getByRole("button",{name:"Open team draw",exact:true}).click();
  const desk=page.getByRole("region",{name:"Private team tournament desk"});
  await desk.getByRole("button",{name:"Open "+teams.join(" vs "),exact:true}).click();
  return desk;
}
export async function addTeamPassport(base,event,organiser,team,code){
  return view(base,event,organiser,"/event-studio",async page=>{
    await page.getByRole("button",{name:"Open Teams and check-in",exact:true}).click();
    const row=page.getByRole("listitem").filter({has:page.getByRole("heading",{name:team,exact:true})});
    await row.getByRole("button",{name:"Add player",exact:true}).click();
    await row.getByRole("searchbox",{name:"Name or WPU Passport ID"}).fill("darren");
    await row.getByRole("button",{name:"Search",exact:true}).click();
    await row.getByRole("button",{name:"Darren Phaseone "+code,exact:true}).click();
    await row.getByRole("button",{name:"Add to "+team,exact:true}).click();
    await page.getByRole("status").filter({hasText:"Darren Phaseone added."}).waitFor();
  });
}
export async function saveDeadline(base,event,organiser,teams,due){
  return view(base,event,organiser,"/event-studio",async page=>{
    const desk=await organiserDraw(page,teams);
    await desk.getByText("Set lineup deadline",{exact:true}).click();
    await desk.getByLabel("Lineup deadline (this device’s time)").fill(due.slice(0,16));
    await desk.getByRole("button",{name:"Save deadline",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Lineup deadline saved."}).waitFor();
  });
}
export async function requestReserve(base,event,captain,request){
  return view(base,event,captain,"/event-studio/team",async page=>{
    await page.getByText("Request substitution",{exact:true}).click();
    await page.getByLabel("Match",{exact:true}).selectOption(request.match);
    await page.getByLabel("Player to replace",{exact:true}).selectOption(String(request.outPlayer));
    assert.equal(await page.getByLabel("Reserve",{exact:true}).locator("option",{hasText:"Test Reserve Woman"}).count(),0);
    await page.getByLabel("Reserve",{exact:true}).selectOption(String(request.reserve));
    await page.getByLabel("Reason",{exact:true}).fill(request.reason);
    await page.getByRole("button",{name:"Send for approval"}).click();
    await page.getByText(/Waiting for organiser review/).waitFor();
  });
}
export async function verifyDeadlineDisplay(base,event,captain,deadline){
  return view(base,event,captain,"/event-studio/team",async page=>{
    const shown=page.locator("time").filter({hasText:/Your time.*Asia\/Singapore/});
    await shown.first().waitFor();
    assert.ok((await shown.all()).length>0);
    assert.equal(await shown.first().getAttribute("datetime"),deadline);
    await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
    const translated=page.locator("time").filter({hasText:/您的时间.*Asia\/Singapore/});
    await translated.first().waitFor();
    assert.equal(await translated.first().getAttribute("datetime"),deadline);
  },"Asia/Singapore");
}
export async function approveReserve(base,event,organiser,teams){
  return view(base,event,organiser,"/event-studio",async page=>{
    const desk=await organiserDraw(page,teams);
    const row=desk.locator("ol.es-team-list > li").first();
    await row.getByText(/Substitution waiting for review/).waitFor();
    assert.equal(await row.getByRole("button",{name:"Start match"}).isDisabled(),true);
    await row.getByLabel("Substitution review note").fill("Cleared in the synthetic review.");
    await row.getByRole("button",{name:"Approve substitution",exact:true}).click();
    await row.getByText(/Substitution approved/).waitFor();
    await row.getByText(/Test Reserve Man vs/).waitFor();
    assert.equal(await row.getByRole("button",{name:"Start match"}).isEnabled(),true);
  });
}
export async function assignTeamOfficial(base,event,organiser,teams,code){
  return view(base,event,organiser,"/event-studio",async page=>{
    const desk=await organiserDraw(page,teams);
    const line=desk.locator("ol.es-team-list > li").first();
    await line.getByText("Assign a match official",{exact:true}).click();
    await line.getByLabel("Official’s WPU Passport ID").fill(code);
    await line.getByRole("button",{name:"Assign official",exact:true}).click();
    await line.getByText("Match official · Team Line Referee",{exact:true}).waitFor();
  });
}



export async function verifyTeamAttentionLine(base,event,organiser,item,exactLabel,otherLabel){
  return view(base,event,organiser,"/event-studio",async page=>{
    const attention=page.getByRole("region",{name:"Event attention",exact:true});
    const row=attention.getByRole("listitem").filter({has:page.getByText(item.matchCode,{exact:true})});
    const label={"court-conflict":"Review overlapping court bookings","player-conflict":"Review player overlap",
      "rest-conflict":"Review player rest","referee-conflict":"Review referee conflict"}[item.reason];
    await row.getByRole("button",{name:label,exact:true}).press("Enter");
    const panel=page.getByRole("dialog",{name:"Team match",exact:true});
    await panel.getByRole("heading",{name:exactLabel,exact:true}).waitFor();
    assert.equal(await panel.getByRole("heading",{name:otherLabel,exact:true}).count(),0);
    await panel.getByRole("button",{name:"Show all matches in this tie",exact:true}).press("Enter");
    await panel.getByRole("heading",{name:otherLabel,exact:true}).waitFor();
    await panel.getByRole("button",{name:"Close",exact:true}).press("Enter");
    await panel.waitFor({state:"hidden"});
  },"UTC",true);
}


export async function verifyTeamAttentionMove(base,event,organiser,item,unchanged){
  return view(base,event,organiser,"/event-studio",async page=>{
    await page.setViewportSize({width:1440,height:900});
    const attention=page.getByRole("region",{name:"Event attention",exact:true});
    const row=attention.getByRole("listitem").filter({has:page.getByText(item.matchCode,{exact:true})});
    const action=row.getByRole("button",{name:"Preview one fix",exact:true});
    await action.press("Enter");
    const panel=page.getByRole("dialog",{name:"Move team match",exact:true});
    const review=panel.getByRole("region",{name:"Recommended move",exact:true});
    await review.getByText(/^Current · /).waitFor();
    await review.getByText(/^New · /).waitFor();
    await unchanged();
    await panel.getByRole("button",{name:"Close",exact:true}).press("Enter");
    await page.waitForFunction(()=>document.activeElement?.textContent==="Preview one fix");
    await action.press("Enter");
    await panel.getByRole("button",{name:"Confirm move",exact:true}).press("Enter");
    await attention.getByRole("status").filter({hasText:"Move saved."}).waitFor();
    await page.waitForFunction(()=>document.activeElement?.textContent==="Event attention");
  },"UTC",true);
}

