import assert from "node:assert/strict";
import { chromium } from "playwright";
const width=Number(process.argv[2]??390), port=Number(process.env.WPU_SOLO_PORT??3100);
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
const page=await browser.newPage({viewport:{width,height:950}});
page.setDefaultTimeout(9000);
const entryWrites=[];
page.on("request",r=>{
 if(r.method()==="POST"&&new URL(r.url()).pathname==="/api/events/entries")entryWrites.push(r.allHeaders());
});
const base="http://localhost:"+port, solo=base+"/_solo", button=(name)=>page.getByRole("button",{name,exact:true});
async function role(name,display){
 await page.goto(solo);
 await button("Switch to "+name+" Passport").click();
 await page.getByText(display,{exact:true}).first().waitFor();
}
async function addDOB(){
 await page.getByLabel("Date of birth").fill("1990-01-01");
 await button("Save and continue").click();
}
const nav=page.getByRole("navigation",{name:"Tournament progress"});
const view=async(label,value)=>width>640?nav.getByRole("button",{name:new RegExp("^"+label)}).click():page.getByLabel("View",{exact:true}).selectOption(value);
const submitScore=async(a,b,reason)=>{
 const fields=page.locator(".es-run-score input[type=number]");
 await fields.nth(0).fill(String(a));await fields.nth(1).fill(String(b));
 if(reason)await page.getByLabel("Correction reason").fill(reason);
 await button(reason?"Save correction":"Save score").click();
 await fields.first().waitFor({state:"detached"});
};
try{
 await role("Captain","Taylor Captain");
 await page.goto(solo); const entryURL=await page.getByRole("link",{name:"free doubles entry"}).getAttribute("href");
 await page.goto(base+entryURL);await addDOB();
 await button("Create pair and invite partner").click();
 const inviteBox=page.getByLabel("Link for your partner");await inviteBox.waitFor();const invite=await inviteBox.inputValue();
 await role("Partner","Jordan Partner"); await page.goto(invite); await addDOB();
 await button("Accept partner invite").click();
 await page.getByText("Your pair has a spot.",{exact:true}).waitFor();
 await page.goto(solo);
 const result=await page.getByRole("link",{name:"Open the local results page"}).getAttribute("href");
 await button("End the test entry window").click();
 await role("Organiser","Test Organiser");
 await page.goto(base+"/event-studio");
 await page.getByRole("button",{name:/Solo Test Cup/}).click();
 const rehearsalWrites=[];
 const watchRehearsal=r=>{if(!["GET","HEAD","OPTIONS"].includes(r.method())&&new URL(r.url()).pathname.startsWith("/api/"))rehearsalWrites.push(r.url());};
 page.on("request",watchRehearsal);
 await button("Rehearse").click();
 await page.getByRole("combobox").filter({has:page.getByRole("option",{name:"Confirmed players",exact:true})}).selectOption("confirmed");
 const timing=page.getByLabel("Minutes per match if not set for a division");
 if(!(await timing.inputValue())){
   const settings=timing.locator("xpath=ancestor::details");
   if(await settings.getAttribute("open")===null)await settings.locator("summary").click();
   await timing.fill("20");
   await page.getByLabel("Minimum rest in minutes if not set for a division").fill("10");
 }
 await button("Run private rehearsal").click();
 await button("Run private rehearsal").waitFor({state:"detached"});
 await view("Draw","draw");
 await button("More options").click();
 await page.getByLabel("One entry number and points per line").fill(Array.from({length:10},(_,i)=>[i+1,10-i].join(",")).join("\n"));
 await button("Use these points in rehearsal").click();
 await button("Simulate remaining pool matches").click();
 await button("Lock this rehearsal draw").click();
 await button("Simulate remaining knockout").click();
 await view("Results","results");
 await page.getByText(/Simulation complete/).waitFor();
 await button("Preview player record").click();
 const preview=page.getByRole("dialog",{name:"Preview player record"});
 const previewRecord=preview.getByRole("region",{name:"Sporting record preview"});
 const picker=preview.getByRole("combobox");
 await picker.selectOption({label:"Taylor Captain"});
 await previewRecord.getByText(/With Jordan Partner/).waitFor();
 const captainFinish=await previewRecord.locator("b").innerText();
 assert.match(captainFinish,/Champion|Runner-up|Tied|Pool stage/);
 await picker.selectOption({label:"Jordan Partner"});
 await previewRecord.getByText(/With Taylor Captain/).waitFor();
 assert.equal(await previewRecord.locator("b").innerText(),captainFinish);
 assert.equal(await preview.getByRole("link").count(),0);
 await preview.evaluate(async el=>{await Promise.all(el.getAnimations().map(animation=>animation.finished));});
 const previewBounds=await preview.boundingBox();
 assert.ok(previewBounds.x>=-1&&previewBounds.x+previewBounds.width<=width+1);
 await preview.getByRole("button",{name:"Close",exact:true}).click();
 assert.deepEqual(rehearsalWrites,[]);
 page.off("request",watchRehearsal);
 await button("Live").click();
 await view("Play","home");
 const checkboxes=page.getByRole("group",{name:"Confirmed pairs"}).getByRole("checkbox");
 await checkboxes.first().waitFor();
 assert.equal(await checkboxes.count(),10);
 for(const c of await checkboxes.all())await c.check();
 await button("Save check-in").click();
 page.once("dialog",d=>d.accept());
 await button("Lock roster and create pools").click();
 await page.getByRole("button",{name:"Open courts",exact:true}).click();
 await page.getByText("Assign courts",{exact:true}).first().click();
 await button("Generate court schedule").click();
 await view("Play","home");
 const scoreNext=async n=>{
   for(let i=0;i<n;i++){
     const score=page.getByRole("button",{name:"Enter score",exact:true}).first();
     await score.click();
     await submitScore(11,6);
   }
 };
 await scoreNext(1);
 await view("Courts","courts");
 await button("Start match").first().click();
 await page.locator(".es-court-fixture-state").getByText("In play",{exact:true}).first().waitFor();
 const changesDuringRehearsal=[];
 const watchLiveCopy=r=>{if(r.method()==="POST"&&new URL(r.url()).pathname==="/api/event-studio/run")changesDuringRehearsal.push(r.postDataJSON());};
 page.on("request",watchLiveCopy);
 await button("Rehearse from current live state").click();
 const copy=page.getByRole("region",{name:"Live court rehearsal"});
 await copy.getByText("2 matches locked.",{exact:false}).waitFor();
 for(const state of ["Finished","In play"]){
   const fixture=copy.locator('.es-timeline-match[data-state="'+state+'"]');
   assert.equal(await fixture.count(),1);
   assert.equal(await fixture.getByRole("button",{name:"Move",exact:true}).count(),0);
 }
 await copy.getByRole("button",{name:"Move",exact:true}).first().click();
 const editor=page.getByRole("dialog",{name:"Move match in rehearsal"});
 await editor.getByLabel("Start time").fill("13:00");
 await button("Check court change").click();
 await button("Move in rehearsal").click();
 await copy.getByText("1 match moved in rehearsal. Live is unchanged.").waitFor();
 assert.deepEqual(changesDuringRehearsal,[]);
 await button("Review changes in Live").click();
 const review=page.getByRole("complementary",{name:"Review rehearsal court changes"});
 await review.getByText(/13:00/).waitFor();
 assert.deepEqual(changesDuringRehearsal,[]);
 await button("Check against Live").click();
 await button("Confirm and apply to Live").waitFor();
 assert.equal(changesDuringRehearsal.length,1);
 assert.equal(changesDuringRehearsal[0].preview,true);
 await button("Confirm and apply to Live").click();
 await page.getByText("Rehearsal court changes applied to Live.",{exact:true}).waitFor();
 assert.equal(changesDuringRehearsal.length,2);
 assert.equal(changesDuringRehearsal[1].confirmed,true);
 page.off("request",watchLiveCopy);
 await view("Play","home");
 await scoreNext(11);
 await button("Review draw preview").click();
 await page.getByLabel("Draw mode").selectOption("seeded");
 const points=page.getByRole("group",{name:"Knockout seeding"}).getByRole("spinbutton");
 await points.first().waitFor();
 assert.equal(await points.count(),3);
 for(let i=0;i<3;i++)await points.nth(i).fill(String(100-i));
 await button("Review qualifiers").click();
 await page.getByRole("checkbox",{name:/checked the qualifiers/}).check();
 await button("Confirm and lock draw").click();
 await page.getByText("Official draw",{exact:true}).waitFor();
 await button("Schedule knockout").click();
 await view("Play","home");
 await scoreNext(5);
 await button("Review results").click();
 await page.getByRole("checkbox",{name:/checked the match outcomes/}).check();
 await button("Publish verified results").click();
 await page.getByRole("link",{name:"View public results"}).waitFor();
 await view("Draw","draw");
 const ladder=page.getByRole("region",{name:"Knockout ladder"});
 await ladder.getByRole("button",{name:"Final",exact:true}).click();
 await ladder.getByRole("region",{name:"Final",exact:true}).getByRole("button",{name:"Correct score",exact:true}).click();
 await submitScore(7,11,"Solo browser score-slip correction");
 const resultsTab=()=>view("Results","results");
 await resultsTab();
 await page.getByText("Corrections saved, not public yet.",{exact:true}).waitFor();
 await page.getByRole("checkbox",{name:/checked the match outcomes/}).check();
 await button("Publish corrected results").click();
 await page.getByText("This version is already public.",{exact:true}).waitFor();
 await role("Partner","Jordan Partner");
 const history=page.getByRole("region",{name:"Sporting record"});
 await history.getByText("Solo Test Cup",{exact:true}).waitFor();
 await history.getByText(/With Taylor Captain/).waitFor();
 assert.equal(await history.getByText(/provisional points/i).count(),0,"Uncategorised Open Doubles remains unranked");
 assert.equal(await history.getByRole("link",{name:"View verified result"}).getAttribute("href"),result);
 await page.goto(base+"/passport/entries");
 await page.getByRole("link",{name:"View verified results"}).click();
 await page.waitForURL(base+result);
 await page.getByText("Organiser-verified results",{exact:true}).waitFor();
 assert.equal(entryWrites.length,4);
 for(const headers of await Promise.all(entryWrites)){
   assert.equal(headers.origin,base);
   assert.ok(!headers.referer,"Private entry requests must not include a referrer");
 }
 console.log("Solo roles, private previews, confirmed live court changes, tournament UI, corrections and Passport discovery passed at",width);
}catch(e){console.error("Solo browser journey did not complete",e,await page.locator("body").innerText().then(s=>s.slice(0,2000)).catch(()=>null));process.exitCode=1;}
finally{await browser.close();}
