import assert from "node:assert/strict";
import {mkdir,readFile} from "node:fs/promises";
import { chromium } from "playwright";
const width=Number(process.argv[2]??390), port=Number(process.env.WPU_SOLO_PORT??3100);
const evidence=process.env.WPU_QA_PODIUM_EVIDENCE;
const publicPortraitQA=process.env.WPU_QA_PUBLIC_PORTRAIT==="1";
let portraitPage,portraitURL,privatePortraitURL;
if(evidence)await mkdir(evidence,{recursive:true});
const capture=async(region,label)=>{if(evidence)await region.screenshot({path:evidence+"/"+width+"-"+label+".png",animations:"disabled"});};
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
const page=await browser.newPage({viewport:{width,height:950}});
page.setDefaultTimeout(9000);
const entryWrites=[];
page.on("request",r=>{
 if(r.method()==="POST"&&new URL(r.url()).pathname==="/api/events/entries")entryWrites.push(r.allHeaders());
});
const base="http://localhost:"+port, solo=base+"/_solo", button=(name)=>page.getByRole("button",{name,exact:true});
async function role(name,display,target=page){
 await target.goto(solo);
 await target.getByRole("button",{name:"Switch to "+name+" Passport",exact:true}).click();
 await target.getByText(display,{exact:true}).first().waitFor();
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
 if(reason){
   const receipt=page.getByRole("dialog",{name:"Match result",exact:true});
   await receipt.getByText(/Correction saved · Standings and the draw have been updated/).waitFor();
   await receipt.getByText(`${a}–${b}`,{exact:true}).waitFor();
   assert.equal(await receipt.getByRole("button",{name:"Correct score",exact:true}).isEnabled(),true);
   await receipt.getByRole("button",{name:"Close",exact:true}).click();
   await receipt.waitFor({state:"detached"});
 }
};

// Stress the real rendered fixture with long CJK/pinyin and unbroken names.
// Temporary DOM text is restored; this never changes an entrant, score or schedule.
async function checkReadableData(root,containerSelector){
 const names=root.locator(".es-player-label-part > span:last-child");
 const name=names.first();
 await name.waitFor();
 const oldViewport=page.viewportSize();
 const check=async()=>{
  const details=await name.evaluate((el,containerSelector)=>{
   const node=el.firstChild;
   if(!node||node.nodeType!==Node.TEXT_NODE)throw new Error("Expected a plain player name");
   const previous=node.nodeValue;
   try{
    node.nodeValue="欧阳司徒陈伟 (Ouyang Situ Chen Wei) VeryLongInternationalFamilyNameWithoutSpaces";
    const cs=getComputedStyle(el),part=el.closest(".es-player-label-part"),container=el.closest(containerSelector);
    const rect=container?.getBoundingClientRect(),nameRect=el.getBoundingClientRect(),partRect=part?.getBoundingClientRect();
    return {fontSize:parseFloat(cs.fontSize),weight:parseFloat(cs.fontWeight),whiteSpace:cs.whiteSpace,
      wrapping:cs.overflowWrap,visible:!!rect&&rect.width>0&&rect.left>=-1&&rect.right<=innerWidth+1,
      contained:!!partRect&&nameRect.right<=partRect.right+1&&el.scrollWidth<=el.clientWidth+1,
      noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1,
      scrollable:container&&getComputedStyle(container).overflowX==="auto"};
   }finally{node.nodeValue=previous;}
  },containerSelector);
  assert.ok(details.fontSize>=14&&details.fontSize<=16,"Operational player text: "+JSON.stringify(details));
  assert.ok(details.weight<=600,"Player labels must not inherit display heading weight");
  assert.equal(details.whiteSpace,"normal");
  assert.equal(details.wrapping,"anywhere");
  assert.ok(details.visible&&details.contained&&details.noPageOverflow,"Long player label overflows: "+JSON.stringify(details));
  if(containerSelector===".es-pool-table-scroll")assert.ok(details.scrollable,"Wide table must have a local scroll surface");
 };
 try{
  await check();
  if(oldViewport.width<=640&&oldViewport.width>320){
   await page.setViewportSize({...oldViewport,width:320});
   await check();
  }
 }finally{await page.setViewportSize(oldViewport);}
}
try{
 await role("Captain","Taylor Captain");
 const appearance=page.getByRole("region",{name:"My player image"});
 await appearance.getByRole("radio",{name:"Automatic avatar",exact:true}).waitFor();
 assert.ok(await appearance.getByRole("radio",{name:"Automatic avatar",exact:true}).isChecked());
 await appearance.getByRole("radio",{name:"Avatar 3",exact:true}).check();
 await appearance.getByRole("button",{name:"Save player image",exact:true}).click();
 await page.getByText("Your player image has been saved.",{exact:true}).waitFor();
 const credential=page.locator("#credential .pp-credential-avatar");
 assert.equal(await credential.getAttribute("src"),"/player-avatars/waypoint-3.webp");
 await page.reload();
 await appearance.getByRole("radio",{name:"Avatar 3",exact:true}).waitFor();
 assert.ok(await appearance.getByRole("radio",{name:"Avatar 3",exact:true}).isChecked());
 assert.equal(await credential.getAttribute("src"),"/player-avatars/waypoint-3.webp");
 assert.ok(await appearance.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
 assert.ok(await appearance.locator(".pp-appearance-option").first().evaluate(el=>el.getBoundingClientRect().height>=44));
 assert.equal(await appearance.locator(".pp-appearance-option").count(),12);
 await appearance.getByRole("radio",{name:"Avatar 12",exact:true}).check();
 await appearance.getByRole("button",{name:"Save player image",exact:true}).click();
 await page.getByText("Your player image has been saved.",{exact:true}).waitFor();
 await page.reload();
 await appearance.getByRole("radio",{name:"Avatar 12",exact:true}).waitFor();
 assert.ok(await appearance.getByRole("radio",{name:"Avatar 12",exact:true}).isChecked());
 assert.equal(await credential.getAttribute("src"),"/player-avatars/waypoint-12.webp");
 await appearance.locator(".pp-appearance-option img").evaluateAll(async images=>{for(const img of images){img.loading="eager";await img.decode();}});
 const photo=await readFile(new URL("./fixtures/passport-photo-synthetic.jpg",import.meta.url));
 await appearance.getByLabel("Upload your own photo",{exact:true}).setInputFiles({name:"synthetic.jpg",mimeType:"image/jpeg",buffer:photo});
 await appearance.getByText("Preview · save to update your Passport",{exact:true}).waitFor();
 await appearance.getByRole("button",{name:"Save player image",exact:true}).click();
 await page.getByText("Your player image has been saved.",{exact:true}).waitFor();
 const photoURL=await credential.getAttribute("src");
 assert.match(photoURL,/^\/api\/passport\/photo\?v=/);
 await page.reload();
 await appearance.getByRole("radio",{name:"Use current photo",exact:true}).waitFor();
 assert.ok(await appearance.getByRole("radio",{name:"Use current photo",exact:true}).isChecked());
 assert.equal(await credential.getAttribute("src"),photoURL);
 await credential.evaluate(async img=>{await img.decode();});
 const photoResponse=await page.request.get(base+photoURL);
 assert.equal(photoResponse.status(),200);
 assert.equal(photoResponse.headers()["content-type"],"image/jpeg");
 assert.match(photoResponse.headers()["cache-control"],/no-store/);
 assert.equal((await page.request.post(base+"/api/passport/photo",{headers:{origin:"https://untrusted.example","content-type":"image/jpeg"},data:photo})).status(),403);
 assert.equal((await page.request.post(base+"/api/passport/photo",{headers:{origin:base,"content-type":"image/jpeg"},data:Buffer.from("invalid")})).status(),400);
 assert.equal((await page.request.post(base+"/api/passport/photo",{headers:{origin:base,"content-type":"image/jpeg"},data:Buffer.alloc(96*1024+1)})).status(),413);
 const anonymous=await browser.newContext();
 try{assert.equal((await anonymous.request.get(base+photoURL)).status(),401);
 assert.equal((await anonymous.request.post(base+"/api/passport/photo",{headers:{origin:base,"content-type":"image/jpeg"},data:photo})).status(),401);}
 finally{await anonymous.close();}

 const oldViewport=page.viewportSize();
 await page.setViewportSize({width:320,height:780});
 assert.ok(await appearance.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
 assert.ok(await appearance.locator(".pp-appearance-option").evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44&&el.getBoundingClientRect().width>=44)));
 await page.setViewportSize(oldViewport);
 await role("Partner","Jordan Partner");
 assert.equal((await page.request.get(base+photoURL)).status(),404);
 await role("Captain","Taylor Captain");
 assert.equal(await credential.getAttribute("src"),photoURL);
 await appearance.getByRole("radio",{name:"Automatic avatar",exact:true}).check();
 await appearance.getByRole("button",{name:"Save player image",exact:true}).click();
 await page.getByText("Your player image has been saved.",{exact:true}).waitFor();
 await page.reload();
 await appearance.getByRole("radio",{name:"Automatic avatar",exact:true}).waitFor();
 assert.ok(await appearance.getByRole("radio",{name:"Automatic avatar",exact:true}).isChecked());
 assert.equal((await page.request.get(base+photoURL)).status(),404);
 await page.goto(solo); const entryURL=await page.getByRole("link",{name:"free doubles entry"}).getAttribute("href");
 await page.goto(base+entryURL);await addDOB();
 await button("Create pair and invite partner").click();
 const inviteBox=page.getByLabel("Link for your partner");await inviteBox.waitFor();const invite=await inviteBox.inputValue();
 await role("Partner","Jordan Partner"); await page.goto(invite); await addDOB();
 await button("Accept partner invite").click();
 await page.getByText("Your pair has a spot.",{exact:true}).waitFor();
 await page.goto(solo);
 const result=await page.getByRole("link",{name:"Open the local results page"}).getAttribute("href");
 if(publicPortraitQA){
   portraitPage=await browser.newPage({viewport:{width,height:950}});
   await role("Captain","Taylor Captain",portraitPage);
   const picker=portraitPage.getByRole("region",{name:"My player image"});
   await picker.getByLabel("Upload your own photo",{exact:true}).setInputFiles({name:"synthetic.jpg",mimeType:"image/jpeg",buffer:photo});
   await picker.getByText("Preview · save to update your Passport",{exact:true}).waitFor();
   await picker.getByRole("button",{name:"Save player image",exact:true}).click();
   await portraitPage.getByText("Your player image has been saved.",{exact:true}).waitFor();
   privatePortraitURL=await portraitPage.locator("#credential .pp-credential-avatar").getAttribute("src");
   assert.match(privatePortraitURL,/^\/api\/passport\/photo\?v=/);
   // Standalone public profile and verified-result photo sharing are independent.
   const visibility=portraitPage.getByRole("region",{name:"Sporting profile visibility"});
   const makePublic=visibility.getByRole("button",{name:"Make profile public",exact:true});
   await makePublic.waitFor();
   assert.ok(await makePublic.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=48&&r.width>=48&&r.right<=innerWidth+1;}));
   const visitor=await browser.newPage({viewport:{width,height:950}});
   try{
     assert.equal((await visitor.request.get(base+"/api/passport/sporting-visibility")).status(),401);
     assert.equal((await portraitPage.request.post(base+"/api/passport/sporting-visibility",{headers:{origin:"https://untrusted.example"},data:{public:true}})).status(),403);
     await makePublic.click();
     const profileLink=visibility.getByRole("link",{name:"View my public profile",exact:true});
     await profileLink.waitFor();
     const link=await profileLink.getAttribute("href");
     assert.match(link,/^\/players\/[0-9a-f-]{36}$/);
     assert.equal((await visitor.goto(base+link)).status(),200);
     await visitor.getByRole("heading",{name:"Taylor Captain",exact:true}).waitFor();
     assert.equal(await visitor.locator('img[src^="/api/public/sporting-profile/"]').count(),0);
     assert.equal(await visitor.getByText(/@solo\.wpu\.test|1990-01-01/).count(),0);
     await visibility.getByRole("button",{name:"Show my current photo",exact:true}).click();
     await visibility.getByRole("button",{name:"Hide profile photo",exact:true}).waitFor();
     await visitor.reload();
     const publicPhoto=visitor.locator('img[src^="/api/public/sporting-profile/"]');
     await publicPhoto.waitFor();
     const photoLink=await publicPhoto.getAttribute("src");
     const bytes=await visitor.request.get(base+photoLink);
     assert.equal(bytes.status(),200);assert.match(bytes.headers()["cache-control"],/no-store/);
     assert.deepEqual(await bytes.body(),await (await portraitPage.request.get(base+privatePortraitURL)).body());
     assert.ok(await visitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     await portraitPage.reload();
     await visibility.getByRole("button",{name:"Hide profile photo",exact:true}).waitFor();
     // Replacement asks about the new photo. Current opted-in users get
     // sharing selected, but may opt out before uploading.
     const replacement=picker.getByLabel("Replace your photo",{exact:true});
     const uploadChoice=picker.getByRole("checkbox",{name:"Share this photo on my public profile and verified results",exact:true});
     await replacement.setInputFiles({name:"synthetic.jpg",mimeType:"image/jpeg",buffer:photo});
     await uploadChoice.waitFor();assert.ok(await uploadChoice.isChecked());
     await uploadChoice.uncheck();
     await picker.getByRole("button",{name:"Save player image",exact:true}).click();
     await portraitPage.getByText("Your player image has been saved.",{exact:true}).waitFor();
     await visibility.getByRole("button",{name:"Show my current photo",exact:true}).waitFor();
     assert.equal((await visitor.request.get(base+photoLink)).status(),404);
     await replacement.setInputFiles({name:"synthetic.jpg",mimeType:"image/jpeg",buffer:photo});
     await uploadChoice.waitFor();assert.equal(await uploadChoice.isChecked(),false);
     await uploadChoice.check();
     await picker.getByRole("button",{name:"Save player image",exact:true}).click();
     await visibility.getByRole("button",{name:"Hide profile photo",exact:true}).waitFor();
     assert.equal((await visitor.request.get(base+photoLink)).status(),200);
     privatePortraitURL=await portraitPage.locator("#credential .pp-credential-avatar").getAttribute("src");
     await visibility.getByRole("button",{name:"Make profile private",exact:true}).click();
     await makePublic.waitFor();
     assert.equal((await visitor.request.get(base+photoLink)).status(),404);
     assert.equal((await visitor.request.get(base+link)).status(),404);
   }finally{await visitor.close();}
   const consent=portraitPage.getByRole("region",{name:"Public result photo"});
   const allow=consent.getByRole("button",{name:"Allow current photo on public results",exact:true});
   await allow.waitFor();
   assert.ok(await allow.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=48&&r.width>=48&&r.right<=innerWidth+1;}));
   assert.equal(await consent.getByText("No separate permission",{exact:true}).count(),1);
   assert.equal((await portraitPage.request.post(base+"/api/passport/public-portrait",{headers:{origin:"https://untrusted.example"},data:{share:false}})).status(),403);
   await allow.click();
   await consent.getByText("Sharing enabled",{exact:true}).waitFor();
   await portraitPage.reload();
   await consent.getByRole("button",{name:"Stop sharing photo",exact:true}).waitFor();
 }
 await button("End the test entry window").click();
 await role("Organiser","Test Organiser");
 await page.goto(base+"/event-studio");
 // Preserve the approved photographic chooser rather than replacing it with generic actions.
 const eventHome=page.locator(".es-workspace-home");
 await eventHome.getByRole("heading",{name:"Your events",exact:true}).waitFor();
 await eventHome.getByRole("button",{name:/^Multi-division tournament/}).waitFor();
 assert.equal(await eventHome.locator(".es-multi-start-art i").count(),3);
 const checkArt=async (selector,labels)=>{
   const cards=eventHome.locator(selector);
   assert.deepEqual(await cards.locator("strong").allTextContents(),labels);
   for(const card of await cards.all()){
     const art=await card.evaluate(el=>getComputedStyle(el,"::before").backgroundImage);
     assert.match(art,/images\/event-studio\/.*\.webp/,"Event choice must retain photographic artwork");
     const bounds=await card.boundingBox();
     assert.ok(bounds && bounds.width>=44 && bounds.height>=44);
   }
 };
 await checkArt(".es-home-tournaments .es-template",["Singles","Doubles","Teams"]);
 if(await eventHome.locator(".es-home-community").count()){
   await checkArt(".es-home-community .es-template",["Clinic","Social","Festival"]);
 }
 // Create a reusable fictional venue on an independent draft; never use the
 // existing Solo fixture for venue writes. The catalogue must survive navigation.
 await eventHome.getByRole("button",{name:/^Singles One player/}).click();
 await page.getByLabel("Tournament name",{exact:true}).fill("Venue Directory QA");
 await page.getByLabel("Date",{exact:true}).fill("2027-02-06");
 await page.getByLabel("Venue",{exact:true}).fill("Fictional Venue QA");
 await button("+ Create a new venue").click();
 await page.getByLabel("Country",{exact:true}).fill("Singapore");
 await page.getByLabel("City",{exact:true}).fill("Singapore");
 assert.equal(await page.getByLabel("Venue time zone",{exact:true}).inputValue(),"","New venues must not silently inherit a different time zone");
 await page.getByLabel("Venue time zone",{exact:true}).fill("Asia/Singapore");
 await page.getByLabel("Number of venue courts",{exact:true}).fill("3");
 await button("Create and select venue").click();
 await page.getByText("Registered venue selected · 3 courts",{exact:true}).waitFor();
 await page.getByText("Choose courts for this event (3)",{exact:true}).click();
 await page.getByLabel("Court 2",{exact:true}).uncheck();
 await page.getByText("Registered venue selected · 2 courts",{exact:true}).waitFor();
 const createdEventPromise=page.waitForResponse(r=>r.request().method()==="POST"&&new URL(r.url()).pathname==="/api/event-studio"&&r.request().postDataJSON()?.action==="create");
 await button("Create private draft").click();
 const createdResponse=await createdEventPromise;assert.equal(createdResponse.status(),201,await createdResponse.text());
 const directoryDraft=(await createdResponse.json()).event;
 assert.ok(directoryDraft.draft.venueId&&directoryDraft.draft.venueCourtIds.length===2);
 const seededPlan=await page.request.get(base+"/api/event-studio/schedule?event="+directoryDraft.id);
 assert.equal(seededPlan.status(),200);
 assert.deepEqual((await seededPlan.json()).book.plans[0].courts.map(c=>c.name),["Court 1","Court 3"]);
 await page.getByText("Venue Directory QA",{exact:true}).first().waitFor();
 // Verify autosave using this newly created private draft, never the Solo fixture.
 await view("Courts","courts");
 await page.getByRole("heading",{name:"Days & courts",exact:true}).waitFor();
 await page.getByLabel("New court",{exact:true}).fill("QA Practice Court");
 await button("Add court").click();
 await page.getByText("QA Practice Court added to the private plan.",{exact:true}).waitFor();
 await page.getByLabel("New day",{exact:true}).fill("2027-02-07");
 await button("Add day").click();
 await page.getByText(/added to the private plan\./).first().waitFor();
 const savedPlan=page.locator(".es-plan-save-state.is-saved");
 await savedPlan.waitFor();
 const courtEditor=page.locator(".es-schedule-hours form").first();
 if(!await courtEditor.isVisible())await page.locator(".es-venue-court summary").first().click();
 await courtEditor.getByLabel("Court name",{exact:true}).fill("QA Centre Court");
 await courtEditor.getByLabel("Court name",{exact:true}).press("Tab");
 await page.getByText("QA Centre Court updated in the private plan.",{exact:true}).waitFor();
 await courtEditor.getByLabel("From",{exact:true}).selectOption("08");
 await savedPlan.waitFor();
 const persisted=(await (await page.request.get(base+"/api/event-studio/schedule?event="+directoryDraft.id)).json()).book.plans[0];
 assert.deepEqual(persisted.days,["2027-02-06","2027-02-07"]);
 assert.deepEqual(persisted.courts.map(c=>c.name),["QA Centre Court","Court 3","QA Practice Court"]);
 assert.ok(persisted.windows.some(w=>w.date==="2027-02-07"&&w.court===persisted.courts[0].id&&w.start===480));
 await page.goto(base+"/event-studio");
 await eventHome.getByRole("button",{name:/^Multi-division tournament/}).click();
 await page.getByLabel("Venue",{exact:true}).fill("Fictional Venue QA");
 await page.getByRole("button",{name:/^Fictional Venue QA.*Singapore/}).click();
 await page.getByText("Registered venue selected · 3 courts",{exact:true}).waitFor();
 // Exercise the actual multi-division review and recovery with no event writes.
 const wizardWrites=[];
 const watchWizard=req=>{if(!["GET","HEAD","OPTIONS"].includes(req.method())&&new URL(req.url()).pathname.startsWith("/api/"))wizardWrites.push(req.url());};
 page.on("request",watchWizard);
 await page.getByLabel("Tournament name",{exact:true}).fill("Multi-division review QA");
 await page.getByLabel("First day",{exact:true}).fill("2027-02-06");
 await button("Choose divisions").click();
 const categories=page.getByRole("group",{name:"Categories",exact:true});
 await categories.getByRole("checkbox",{name:"Open Singles",exact:true}).check();
 await categories.getByRole("checkbox",{name:"Open Doubles",exact:true}).check();
 await button("Add 2 divisions to draft").click();
 await button("Set division rules").click();
 const singlesPanel=page.locator("details.es-multi-panel").filter({has:page.locator("summary").filter({hasText:/^Open singles/})});
 await singlesPanel.locator(":scope > summary").click();
 await singlesPanel.getByLabel("Capacity (players)",{exact:true}).fill("1");
 await button("Review tournament").click();
 await page.getByText(/Open singles needs a capacity/).waitFor();
 assert.equal(await button("Create draft and plan courts").isEnabled(),false);
 const editRules=page.getByRole("button",{name:"Edit rules for Open singles",exact:true});
 for(const w of [320,390,768,1280]){
   await page.setViewportSize({width:w,height:950});
   assert.ok(await editRules.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=48&&r.width>=48&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;}),"Review action geometry at "+w);
 }
 await page.setViewportSize({width,height:950});
 await editRules.click();
 await page.waitForFunction(()=>document.activeElement?.tagName==="SUMMARY"&&document.activeElement.textContent.startsWith("Open singles"));
 assert.equal(await singlesPanel.evaluate(el=>el.open),true);
 await singlesPanel.getByLabel("Capacity (players)",{exact:true}).fill("16");
 await button("Review tournament").click();
 assert.equal(await button("Create draft and plan courts").isEnabled(),true);
 await button("Edit event details").click();
 assert.equal(await page.getByLabel("Tournament name",{exact:true}).inputValue(),"Multi-division review QA");
 await button("Choose divisions").click();
 await page.getByRole("heading",{name:"Selected divisions (2)",exact:true}).waitFor();
 assert.deepEqual(wizardWrites,[],"Review and direct correction are draft-only, without API writes.");
 page.off("request",watchWizard);
 // Do not create another event. Return to the original isolated fixture.
 const acceptLeave=dialog=>dialog.accept();page.on("dialog",acceptLeave);
 try{await button("Back to your events").click();await eventHome.getByRole("button",{name:/^Multi-division tournament/}).waitFor();}finally{page.off("dialog",acceptLeave);}
 await page.getByRole("button",{name:/Solo Test Cup/}).click();
 const studioApi=base+"/api/event-studio";
 const {events}=await (await page.request.get(studioApi)).json();
 const fixture=events.find(event=>event.draft.title==="Solo Test Cup");
 const venueApi=studioApi+"/schedule";
 const {book,revision}=await (await page.request.get(venueApi+"?event="+fixture.id)).json();
 // Leave room for the rehearsed delay and the knockout on the same day.
 for(const plan of book.plans)for(const window of plan.windows)window.end=22*60;
 const planned=await page.request.post(venueApi,{headers:{Origin:base},data:{event:fixture.id,revision,book}});
 assert.equal(planned.status(),200,await planned.text());
 const rehearsalWrites=[];
 const watchRehearsal=r=>{if(!["GET","HEAD","OPTIONS"].includes(r.method())&&new URL(r.url()).pathname.startsWith("/api/"))rehearsalWrites.push(r.url());};
 page.on("request",watchRehearsal);
 if(width<=640){
   assert.deepEqual(await page.getByLabel("View",{exact:true}).locator("option").allTextContents(),["Overview","Players","Draw","Courts","Results"]);
 }else{
   assert.deepEqual(await nav.getByRole("button").locator("strong").allTextContents(),["Overview","Players","Draw","Courts","Results"]);
 }
 await button("Rehearse").click();
 await page.getByRole("heading",{name:"Set up rehearsal",exact:true}).waitFor();
 await view("Courts","courts");
 await page.getByRole("status").filter({hasText:"Start a rehearsal to open Courts."}).waitFor();
 await view("Draw","draw");
 await page.getByRole("status").filter({hasText:"Start a rehearsal to open Draw."}).waitFor();
 if(width<=640)assert.equal(await page.getByLabel("View",{exact:true}).inputValue(),"rehearsal-setup");
 else assert.equal(await nav.locator('[aria-current="page"]').count(),0);
 await page.getByRole("combobox").filter({has:page.getByRole("option",{name:"Confirmed players",exact:true})}).selectOption("confirmed");
 await button("Start rehearsal").click();
 const drawHeading=page.getByRole("heading",{name:"Draw preview",exact:true});
 await drawHeading.waitFor();
 const pools=page.getByRole("region",{name:"Pool stage standings",exact:true});
 await pools.getByRole("heading",{name:"Group A",exact:true}).waitFor();
 const firstMove=pools.getByRole("button",{name:/^Move /}).first();
 await firstMove.click();
 await pools.getByLabel("Destination pool").waitFor();
 await firstMove.click();
 await view("Players","entries");
 await page.getByRole("region",{name:"Rehearsal player list"}).waitFor();
 await view("Draw","draw");
 await pools.getByRole("heading",{name:"Group A",exact:true}).waitFor();
 assert.equal(await page.getByRole("region",{name:"Rehearsal knockout controls"}).count(),0);
 assert.equal(await page.getByRole("region",{name:"Knockout ladder",exact:true}).count(),0);
 assert.ok(await drawHeading.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))<=33);
 const [headingBox,simulateBox]=await Promise.all([drawHeading.boundingBox(),button("Simulate remaining pool matches").boundingBox()]);
 assert.ok(simulateBox.y-headingBox.y<260,"Pool actions should be close to the Draw heading, got "+(simulateBox.y-headingBox.y)+"px");
 await page.getByText("Run details",{exact:true}).click();
 await page.getByText("Nothing here changes real entries, matches or results.",{exact:true}).waitFor();
 await page.getByText("Run details",{exact:true}).click();
 await button("More options").click();
 await page.getByLabel("One entry number and points per line").fill(Array.from({length:10},(_,i)=>[i+1,10-i].join(",")).join("\n"));
 await button("Use these points in rehearsal").click();
 await button("Pools").click();
 await button("Simulate remaining pool matches").click();
 await pools.getByText("Advances",{exact:true}).first().waitFor();
 // Guided rehearsal uses EditGroups cards, not the legacy standings summary table.
 await checkReadableData(pools,".es-pool-card");
 await view("Courts","courts");
 await page.getByRole("region",{name:"Schedule preview",exact:true}).waitFor();
 await view("Draw","draw");
 await pools.getByText("Advances",{exact:true}).first().waitFor();
 await button("Review knockout draw").click();
 await page.getByRole("region",{name:"Knockout ladder",exact:true}).waitFor();
 await view("Courts","courts");
 await view("Draw","draw");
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
 await button("Prepare").click();
 await view("Overview","home");
 await page.getByRole("region",{name:"Event readiness"}).getByRole("button",{name:"Open live check-in",exact:true}).first().click();
 const checkboxes=page.getByRole("group",{name:"Confirmed pairs"}).getByRole("checkbox");
 await checkboxes.first().waitFor();
 assert.equal(await checkboxes.count(),10);
 for(const c of await checkboxes.all())await c.check();
 await button("Save check-in").click();
 await button("Generate pools").click();
 await button("Open draw").click();
 await page.getByRole("heading",{name:"All pools",exact:true}).waitFor();
 await page.getByRole("navigation",{name:"Draw stage"}).getByRole("button",{name:"Pools",exact:true}).getAttribute("aria-pressed").then(active=>assert.equal(active,"true"));
 await view("Overview","home");
 // The shared mobile shortcut must navigate via the same view state, without modifying the fixture.
 const shortcut=page.getByRole("button",{name:"Go to court board",exact:true});
 if(width<=640){
   await shortcut.waitFor();
   const target=await shortcut.boundingBox();
   assert.ok(target && target.width>=44 && target.height>=44,"Court board shortcut has a 44px minimum touch target");
   await shortcut.click();
   await shortcut.waitFor({state:"hidden"});
   assert.equal(await page.getByLabel("View",{exact:true}).inputValue(),"courts");
   await view("Overview","home");
 }else{
   assert.equal(await shortcut.count(),0,"No duplicate visible desktop court board control");
 }
 assert.equal(await page.locator("[data-waypoint-experience]").getAttribute("data-waypoint-experience"),"2.1");
 await page.getByRole("button",{name:"Open Courts",exact:true}).click();
 await page.getByText("Assign courts",{exact:true}).first().click();
 await button("Preview court assignments").click();
 await page.getByRole("region",{name:"Schedule preview",exact:true}).waitFor();
 await button("Save court assignments").click();
 const timeline=page.getByRole("region",{name:"Court timeline",exact:true});
 const courts=timeline.getByRole("combobox",{name:"Court",exact:true});
 if(width<=640){
   await courts.waitFor();
   assert.ok((await courts.getByRole("option").count())>1);
   const first=await courts.inputValue();
   assert.equal(first,"","The guided phone court board defaults to All courts");
   const count=await timeline.getByRole("article").count();
   assert.ok(count>1);
   await courts.selectOption({index:1});
   const courtName=await courts.locator("option:checked").innerText();
   await timeline.getByRole("article",{name:courtName,exact:true}).waitFor();
   assert.equal(await timeline.getByRole("article").count(),1);
   await courts.selectOption(first);
   assert.equal(await timeline.getByRole("article").count(),count);
 }
 const firstDelay=timeline.getByRole("button",{name:"Running late?",exact:true}).first();
 await firstDelay.waitFor();
 await checkReadableData(timeline,".es-timeline-match");
 const initialTimes=await timeline.locator(".es-timeline-match").evaluateAll(items=>items.map(el=>el.getAttribute("data-time")));
 await firstDelay.click();
 const delayPanel=page.getByRole("dialog",{name:"Running late?",exact:true});
 await delayPanel.getByRole("button",{name:"Custom",exact:true}).click();
 await delayPanel.getByLabel("Delay in minutes").fill("100");
 const delayPosts=[];
 const watchDelay=r=>{if(r.method()==="POST"&&new URL(r.url()).pathname==="/api/event-studio/run")delayPosts.push(r.postDataJSON());};
 page.on("request",watchDelay);
 await delayPanel.getByRole("button",{name:"Preview delay",exact:true}).click();
 await delayPanel.getByRole("region",{name:"Matches that will move"}).getByText("Nothing has changed yet.",{exact:false}).waitFor();
 assert.equal(delayPosts.length,1);
 assert.equal(delayPosts[0].preview,true);
 assert.deepEqual(await timeline.locator(".es-timeline-match").evaluateAll(items=>items.map(el=>el.getAttribute("data-time"))),initialTimes);
 await delayPanel.getByRole("button",{name:"Apply to live schedule",exact:true}).click();
 await delayPanel.waitFor({state:"hidden"});
 assert.equal(delayPosts.length,2);
 assert.equal(delayPosts[1].confirmed,true);
 page.off("request",watchDelay);

 const playerPage=await browser.newPage({viewport:{width,height:950}});
 await role("Captain","Taylor Captain",playerPage);
 await playerPage.goto(base+"/passport/entries");
 const playerMatch=playerPage.getByRole("region",{name:"Match schedule"});
 assert.equal(await playerMatch.getByRole("heading",{name:"Next match"}).count(),0,"Unreleased bookings stay private");
 await button("Refresh schedule preview").click();
 await button("Preview detailed fixtures").click();
 await page.getByRole("region",{name:"Spectator schedule preview"}).waitFor();
 await button("Publish detailed fixtures").click();
 await page.getByRole("status").filter({hasText:"Detailed fixtures are public."}).waitFor();
 await playerPage.reload();
 await playerMatch.getByRole("heading",{name:"Next match"}).waitFor();
 assert.match(await playerMatch.innerText(),/\d\d:\d\d · Court/);
 const refreshed=playerPage.waitForResponse(r=>new URL(r.url()).pathname==="/passport/entries"&&r.ok());
 await playerPage.getByRole("button",{name:"Refresh schedule"}).click();
 await refreshed;
 await playerMatch.getByRole("heading",{name:"Next match"}).waitFor();
 await playerPage.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
 await playerPage.getByRole("heading",{name:"我的赛事报名",exact:true}).waitFor();
 await playerPage.getByRole("region",{name:"比赛赛程",exact:true}).getByRole("heading",{name:"下一场比赛",exact:true}).waitFor();
 const translatedMatch=await playerPage.getByRole("region",{name:"比赛赛程",exact:true}).innerText();
 assert.match(translatedMatch,/\d\d:\d\d · \d+ 号场地/);
 assert.match(translatedMatch,/新加坡.*时间/);
 assert.match(translatedMatch,/[A-Z]+ 组 · 第 \d+ 轮/);
 assert.doesNotMatch(translatedMatch,/\bCourt\b|\bPool\b|\bRound\b/);
 await playerPage.getByRole("button",{name:"刷新赛程",exact:true}).waitFor();
 await playerPage.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
 await playerPage.close();
 await view("Overview","home");
 const matchCard=page.locator(".es-result-matches > li").filter({has:page.getByRole("button",{name:"Change court",exact:true})}).first();
 await matchCard.waitFor();
 await checkReadableData(matchCard,".es-result-matches > li");
 const fixtureViewport=page.viewportSize();
 for(const testWidth of [320,390,768,1280]){
  await page.setViewportSize({...fixtureViewport,width:testWidth});
  const metrics=await matchCard.evaluate(el=>({
   contained:el.scrollWidth<=el.clientWidth+1,
   pageFits:document.documentElement.scrollWidth<=innerWidth+1,
   controls:[...el.querySelectorAll(".es-match-title,.es-result-match-main .es-reg-actions>button")].map(btn=>{
    const rect=btn.getBoundingClientRect();return {height:rect.height,width:rect.width};
   })
  }));
  assert.ok(metrics.contained&&metrics.pageFits,"Fixture fits at "+testWidth+": "+JSON.stringify(metrics));
  assert.ok(metrics.controls.length>=2&&metrics.controls.every(b=>b.height>=47&&b.width>=47),"Fixture actions at "+testWidth+": "+JSON.stringify(metrics));
  if(testWidth===390||testWidth===1280)await capture(matchCard,"fixture-"+testWidth);
 }
 await page.setViewportSize(fixtureViewport);
 await matchCard.getByRole("button",{name:"Change court",exact:true}).click();
 const moveDesk=page.getByRole("dialog",{name:"Move match",exact:true});
 await moveDesk.getByRole("button",{name:"Check court change",exact:true}).waitFor();
 await moveDesk.getByRole("button",{name:"Score",exact:true}).click();
 const sameDesk=page.getByRole("dialog",{name:"Enter score",exact:true});
 await sameDesk.getByRole("button",{name:"Change court",exact:true}).waitFor();
 await capture(sameDesk,"live-match-workspace");
 await sameDesk.getByRole("button",{name:"Close",exact:true}).click();
 assert.equal(await page.getByRole("dialog").count(),0,"One match panel closes without changing page");
 const scoreNext=async n=>{
   for(let i=0;i<n;i++){
     const score=page.getByRole("button",{name:"Enter score",exact:true}).first();
     await score.click();
     await page.getByRole("dialog",{name:"Enter score",exact:true}).waitFor();
     await submitScore(11,6);
   }
 };
 await view("Draw","draw");
 await button("View Pool A").click();
 const livePool=page.getByRole("dialog",{name:"Pool A"});
 const standings=livePool.getByRole("region",{name:"Pool A standings table",exact:true});
 await standings.waitFor();
 await checkReadableData(standings,".es-responsive-standings");
 const standingsViewport=page.viewportSize();
 const standingsWrites=[];
 const observeStandings=r=>{if(r.method()==="POST"&&new URL(r.url()).pathname.startsWith("/api/event-studio"))standingsWrites.push(r.url());};
 page.on("request",observeStandings);
 try{
  for(const testWidth of [320,390,768,1280]){
   await page.setViewportSize({...standingsViewport,width:testWidth});
   const entry=standings.getByRole("button",{name:/Standings details$/}).first();
   await entry.waitFor();
   assert.ok((await entry.boundingBox()).height>=47,"Entry details touch target");
   const metrics=await standings.evaluate(el=>{
    const visible=n=>!!n?.getClientRects().length;
    return {width:el.clientWidth,scroll:el.scrollWidth,pageFits:document.documentElement.scrollWidth<=innerWidth+1,
      names:visible(el.querySelector(".es-league-name")),wl:visible(el.querySelector("thead .es-league-narrow")),
      wide:visible(el.querySelector("thead .es-league-extra"))};
   });
   assert.ok(metrics.names&&metrics.pageFits,"Standings fit at "+testWidth+": "+JSON.stringify(metrics));
   if(metrics.width<=544){
    assert.ok(metrics.wl&&!metrics.wide&&metrics.scroll<=metrics.width+1,"Compact standings show key columns, no horizontal scroll: "+JSON.stringify(metrics));
   }
   await entry.click();
   const detail=standings.locator(".es-standing-details");
   await detail.waitFor();
   for(const label of ["Played","Wins–losses","Points for","Points against","Point difference"])await detail.getByText(label,{exact:true}).waitFor();
   assert.equal(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   if(testWidth===390||testWidth===1280)await capture(standings,"standings-expanded-"+testWidth);
   await entry.click();
   await detail.waitFor({state:"detached"});
   console.log("Responsive standings and full statistics "+testWidth+"px / "+metrics.width+"px card");
  }
 }finally{page.off("request",observeStandings);await page.setViewportSize(standingsViewport);}
 assert.deepEqual(standingsWrites,[],"Opening standings details never sends a tournament command");
 await livePool.getByText("Pool matches",{exact:true}).click();
 await livePool.getByRole("button",{name:"Enter score",exact:true}).first().click();
 await page.getByRole("dialog",{name:"Enter score",exact:true}).waitFor();
 await submitScore(11,6);
 await view("Courts","courts");
 await button("Start match").first().click();
 await timeline.getByText("In play · locked",{exact:true}).first().waitFor();
 const changesDuringRehearsal=[];
 const watchLiveCopy=r=>{if(r.method()==="POST"&&new URL(r.url()).pathname==="/api/event-studio/run")changesDuringRehearsal.push(r.postDataJSON());};
 page.on("request",watchLiveCopy);
 // Court navigation must persist between the live division and its isolated rehearsal.
 const liveCourtPicker=timeline.getByRole("combobox",{name:"Court",exact:true});
 await liveCourtPicker.selectOption({index:1});
 const rememberedCourt=await liveCourtPicker.inputValue();
 await button("Rehearse from current live state").click();
 const copy=page.getByRole("region",{name:"Live court rehearsal"});
 await copy.getByText("2 matches locked.",{exact:false}).waitFor();
 const rehearsalCourtPicker=copy.getByRole("combobox",{name:"Court",exact:true});
 assert.equal(await rehearsalCourtPicker.inputValue(),rememberedCourt,"Rehearsal preserves the selected live court");
 await rehearsalCourtPicker.selectOption("");
 assert.equal(await rehearsalCourtPicker.inputValue(),"");
 assert.deepEqual(changesDuringRehearsal,[],"Changing court filters never writes tournament state");
 for(const state of ["Finished","In play"]){
   const fixture=copy.locator('.es-timeline-match[data-state="'+state+'"]');
   assert.equal(await fixture.count(),1);
   assert.equal(await fixture.getByRole("button",{name:"Move",exact:true}).count(),0);
 }
 const copyDelay=copy.getByRole("button",{name:"Running late?",exact:true}).first();
 await copyDelay.click();
 const copyDelayPanel=page.getByRole("dialog",{name:"Running late?",exact:true});
 await copyDelayPanel.getByRole("button",{name:"Custom",exact:true}).click();
 await copyDelayPanel.getByLabel("Delay in minutes").fill("120");
 await copyDelayPanel.getByRole("button",{name:"Preview delay",exact:true}).click();
 await copyDelayPanel.getByRole("button",{name:"Apply in rehearsal",exact:true}).waitFor();
 assert.deepEqual(changesDuringRehearsal,[]);
 await copyDelayPanel.getByRole("button",{name:"Close",exact:true}).click();
 await copy.getByRole("button",{name:"Move",exact:true}).first().click();
 const editor=page.getByRole("dialog",{name:"Move match in rehearsal"});
 await editor.getByLabel("Start time").fill("16:00");
 await button("Check court change").click();
 await button("Move in rehearsal").click();
 await copy.getByText("1 match moved in rehearsal. Live is unchanged.").waitFor();
 assert.deepEqual(changesDuringRehearsal,[]);
 await button("Review changes in Live").click();
 const review=page.getByRole("complementary",{name:"Review rehearsal court changes"});
 await review.getByText(/16:00/).waitFor();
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
 await view("Overview","home");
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
 await button("Preview court assignments").click();
 await page.getByRole("region",{name:"Schedule preview"}).waitFor();
 await button("Save court assignments").click();
 await page.getByText("Court times saved. The match list is up to date.",{exact:true}).waitFor();
 await view("Overview","home");
 await scoreNext(5);
 // Final scores and explicit publication must stay on the same Event Day view.
 const finishView=()=>width>640?nav.locator("[aria-current=page]").innerText():page.getByLabel("View",{exact:true}).inputValue();
 const beforeFinishView=await finishView();
 await page.getByRole("heading",{name:"Review final results",exact:true}).waitFor();
 const privatePodium=page.getByRole("region",{name:"Provisional podium",exact:true});
 await privatePodium.waitFor();
 const championNames=async podium=>podium.locator('article[data-place="1"] .es-player-label-part > span:last-child').allTextContents();
 const provisionalChampion=await championNames(privatePodium);
 assert.ok(provisionalChampion.length===2,"The doubles podium names both winners");
 await checkReadableData(privatePodium,".wp-results-podium");
 await capture(privatePodium,"organiser-provisional");
 assert.equal(await page.getByRole("region",{name:"Share verified results",exact:true}).count(),0,"Private provisional results cannot create share images.");
 const publish=button("Publish verified results");
 assert.equal(await publish.isEnabled(),false,"Publication needs explicit verification");
 await page.getByRole("checkbox",{name:/checked the match outcomes/}).check();
 const organiserPortraitResponse=publicPortraitQA?page.waitForResponse(r=>new URL(r.url()).searchParams.get("view")==="published-portraits"&&r.status()===200):undefined;
 await publish.click();
 await page.getByRole("link",{name:"View public results"}).waitFor();
 const verifiedPodium=page.getByRole("region",{name:"Final placings",exact:true});
 await verifiedPodium.waitFor();
 assert.deepEqual(await championNames(verifiedPodium),provisionalChampion);
 // Signed-out spectator sees exactly the verified edition, not the working draft.
 const publicPage=await browser.newPage({viewport:{width,height:950}});
 const publicPodium=publicPage.getByRole("region",{name:"Final placings",exact:true});
 const portraitResponses=[];
 if(publicPortraitQA)publicPage.on("response",r=>{if(new URL(r.url()).pathname.startsWith("/api/public/player-portrait/"))portraitResponses.push(r.status());});
 await publicPage.goto(base+result);
 await publicPodium.waitFor();
 assert.deepEqual(await championNames(publicPodium),provisionalChampion);
 // Switching public results language preserves verified placings and sends no mutations.
 const resultLocaleWrites=[];const observeResultLocale=req=>{if(req.method()!=="GET"&&req.url().includes("/api/"))resultLocaleWrites.push(req.url());};
 publicPage.on("request",observeResultLocale);
 await publicPage.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
 const chinesePodium=publicPage.getByRole("region",{name:"最终名次",exact:true});
 await chinesePodium.waitFor();
 await publicPage.getByRole("heading",{name:"比赛赛果",exact:true}).waitFor();
 assert.deepEqual(await championNames(chinesePodium),provisionalChampion);
 assert.equal(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
 await publicPage.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
 await publicPodium.waitFor();
 assert.deepEqual(resultLocaleWrites,[]);
 publicPage.off("request",observeResultLocale);
 assert.ok(await publicPodium.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
 assert.equal(await publicPage.getByRole("region",{name:"Provisional podium",exact:true}).count(),0);
 if(publicPortraitQA){
   const proof=await page.request.get(base+"/_solo/public-portrait-evidence");
   assert.equal(proof.status(),200,await proof.text());
   assert.deepEqual(await proof.json(),{consent:{available:true,eligible:true,enabled:true},verifiedSlots:1,projected:1,bytes:true,imageStatus:200,imageType:"image/jpeg"},"Exact synthetic public portrait projection and actual public HTTP delivery");
   const initial=await publicPage.request.get(base+result);
   const html=await initial.text();
   const renderedPath=html.match(/src="(\/api\/public\/player-portrait\/[0-9a-f-]{36})"/)?.[1];
   assert.ok(renderedPath,"Initial HTML must actually render the authorized photo");
   const organiserProjection=await (await organiserPortraitResponse).json();
   assert.ok(Object.values(organiserProjection.identities).flat().some(player=>player.photo===renderedPath),"Organiser receives the same consent-gated projection");
   const publicChampionPhoto=publicPodium.locator('img[src^="/api/public/player-portrait/"]');
   if(await publicChampionPhoto.count()){
     const organiserPhoto=verifiedPodium.locator('img[src^="/api/public/player-portrait/"]').first();
     await organiserPhoto.waitFor();
     assert.equal(await organiserPhoto.getAttribute("src"),await publicChampionPhoto.first().getAttribute("src"),"Published organiser and public podium use the same approved portrait");
   }
   const privateBytes=await (await portraitPage.request.get(base+privatePortraitURL)).body();
   const publicBytes=await (await publicPage.request.get(base+renderedPath)).body();
   assert.ok(publicBytes.equals(privateBytes),"Public image must be the exact sanitized private JPEG bytes");
   const decoded=await publicPage.evaluate(async path=>{
      const img=new Image();img.src=path;
      try{await img.decode();return {width:img.naturalWidth,height:img.naturalHeight};}catch(e){return {error:e.name};}
   },renderedPath);
   assert.ok(decoded.width>0&&decoded.width===decoded.height,"Browser must decode the actual public JPEG: "+JSON.stringify(decoded));
   const portrait=publicPage.locator('.es-run-matches .es-player-label-part').filter({has:publicPage.getByText("Taylor Captain",{exact:true})}).locator('img[src^="/api/public/player-portrait/"]').first();
   try{await portrait.waitFor();}catch(e){console.error("Public portrait evidence",{portraitResponses,allProjected:await publicPage.locator('img[src^=\"/api/public/player-portrait/\"]').count(),matchLabels:await publicPage.locator('.es-run-matches .es-player-label-part').allTextContents()});throw e;}
   await portrait.scrollIntoViewIfNeeded();
   await portrait.evaluate(img=>img.decode());
   portraitURL=await portrait.getAttribute("src");
   assert.match(portraitURL,/^\/api\/public\/player-portrait\/[0-9a-f-]{36}$/);
   // Every public rendering of the exact linked participant must use the
   // same revocable path, including winner badges and knockout ladder sides.
   for(const selector of [".es-match-winner",".es-draw-ladder"]){
     const labels=publicPage.locator(selector+" .es-player-label-part").filter({has:publicPage.getByText("Taylor Captain",{exact:true})});
     for(const label of await labels.all()){
       assert.equal(await label.locator("img").getAttribute("src"),portraitURL,"Same exact projected identity in "+selector);
     }
   }

   const imageResponse=await publicPage.request.get(base+portraitURL);
   assert.equal(imageResponse.status(),200);
   assert.equal(imageResponse.headers()["content-type"],"image/jpeg");
   assert.match(imageResponse.headers()["cache-control"],/no-store/);
   assert.equal(await publicPage.locator('.es-player-label-part').filter({has:publicPage.getByText("Jordan Partner",{exact:true})}).locator('img[src^="/api/public/player-portrait/"]').count(),0);
 }
 await capture(publicPodium,"public-verified");
 const publicShare=publicPage.getByRole("region",{name:"Share verified results",exact:true});
 const shareWrites=[];publicPage.on("request",req=>{if(req.method()!=="GET"&&req.url().includes("/api/"))shareWrites.push(req.url());});
 await publicPage.context().grantPermissions(["clipboard-read","clipboard-write"]);
 await publicShare.getByRole("button",{name:"Copy results link"}).click();
 await publicShare.getByText("Results link copied.",{exact:true}).waitFor();
 assert.equal(await publicPage.evaluate(()=>navigator.clipboard.readText()),new URL(result,base).href);
 await publicShare.getByRole("button",{name:"Create podium image"}).click();
 const download=publicShare.getByRole("link",{name:"Download image",exact:true});await download.waitFor();
 assert.ok((await download.getAttribute("href")).startsWith("data:image/png;base64,"));
 const poster=publicShare.getByRole("img",{name:/Verified podium image/});
 await poster.waitFor();
 await poster.evaluate(el=>el.decode());
 assert.ok(await poster.evaluate(el=>el.naturalWidth===1080&&el.naturalHeight>=900&&el.getBoundingClientRect().right<=innerWidth+1));
 for(const target of [...await publicShare.getByRole("button").all(),download]){
  const box=await target.boundingBox();
  assert.ok(box&&box.height>=48&&box.width>=48,"48px public share action: "+await target.innerText()+" "+JSON.stringify(box));
 }
 const downloadedImage=publicPage.waitForEvent("download");await download.click();
 const savedImage=await downloadedImage;assert.equal(savedImage.suggestedFilename(),"verified-podium.png");
 const png=await readFile(await savedImage.path());assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert.deepEqual(shareWrites,[],"Share actions are local; no sporting writes.");
 await capture(publicShare,"public-share-image");
 assert.equal(await finishView(),beforeFinishView,"No trip to Results is required");
 await view("Draw","draw");
 const ladder=page.getByRole("region",{name:"Knockout ladder"});
 await ladder.getByRole("button",{name:"Final",exact:true}).click();
 const finalRound=ladder.getByRole("region",{name:"Final",exact:true});
 const finalScore=finalRound.locator(".es-ladder-score").first();
 await finalScore.waitFor();
 const bracketViewport=page.viewportSize();
 try{
  for(const testWidth of [320,390,768,1280]){
   await page.setViewportSize({...bracketViewport,width:testWidth});
   const scoreMetrics=await finalScore.evaluate(el=>{
    const card=el.closest(".es-ladder-match"),side=el.parentElement,identity=side.querySelector("div");
    const score=el.getBoundingClientRect(),name=identity.getBoundingClientRect();
    return {score:el.innerText,weight:parseFloat(getComputedStyle(el).fontWeight),contained:card.scrollWidth<=card.clientWidth+1,
     separate:name.right<=score.left+1,pageFits:document.documentElement.scrollWidth<=innerWidth+1};
   });
   assert.ok(scoreMetrics.score&&scoreMetrics.contained&&scoreMetrics.separate&&scoreMetrics.pageFits,"Bracket score does not overlap identity at "+testWidth+": "+JSON.stringify(scoreMetrics));
   if(testWidth===390||testWidth===1280)await capture(finalRound,"knockout-final-"+testWidth);
  }
 }finally{await page.setViewportSize(bracketViewport);}

 await ladder.getByRole("region",{name:"Final",exact:true}).getByRole("button",{name:"Correct score",exact:true}).click();
 await submitScore(7,11,"Solo browser score-slip correction");
 const resultsTab=()=>view("Results","results");
 await resultsTab();
 await page.getByText("Corrections saved, not public yet.",{exact:true}).waitFor();
 await privatePodium.waitFor();
 const correctedChampion=await championNames(privatePodium);
 assert.notDeepEqual(correctedChampion,provisionalChampion,"Correction changes the private podium");
 await publicPage.reload();
 await publicPodium.waitFor();
 assert.deepEqual(await championNames(publicPodium),provisionalChampion,"Unpublished correction is not visible to spectators");
 await page.getByRole("checkbox",{name:/checked the match outcomes/}).check();
 await button("Publish corrected results").click();
 await page.getByText("This version is already public.",{exact:true}).waitFor();
 await publicPage.reload();
 await publicPodium.waitFor();
 assert.deepEqual(await championNames(publicPodium),correctedChampion,"Spectator sees corrected champion only after publication");
 await capture(publicPodium,"public-corrected");
 if(publicPortraitQA){
   await portraitPage.getByRole("button",{name:"Stop sharing photo",exact:true}).click();
   await portraitPage.getByText("Separate result-photo permission removed. Your public profile settings still apply.",{exact:true}).waitFor();
   assert.equal((await publicPage.request.get(base+portraitURL)).status(),404);
   await publicPage.reload();
   await publicPodium.waitFor();
   assert.equal(await publicPage.locator('img[src^="/api/public/player-portrait/"]').count(),0);
   await portraitPage.close();
 }
 await publicPage.close();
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
}catch(e){console.error("Solo browser journey did not complete",e,await page.locator("body").innerText().then(s=>s.slice(-5500)).catch(()=>null));process.exitCode=1;}
finally{await browser.close();}







