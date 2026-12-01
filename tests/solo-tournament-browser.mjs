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
 await button("Live").click();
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
 await scoreNext(12);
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
 console.log("Solo roles, tournament UI, corrections and private Passport result discovery passed at",width);
}catch(e){console.error("Solo browser journey did not complete",e);process.exitCode=1;}
finally{await browser.close();}
