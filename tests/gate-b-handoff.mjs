import assert from "node:assert/strict";
import {chromium} from "playwright";
import {verifyOfficialScoring} from "./official-reporting-browser.mjs";

export async function verifyGateBWaitlist({request,signIn,base,event,doubles,entry,withdraw}){
  const [lead,partner]=await Promise.all([
    signIn("gateb-wait-lead","Gate B Waitlist Lead",153),
    signIn("gateb-wait-partner","Gate B Waitlist Partner",154),
  ]);
  for(const {cookie} of [lead,partner])await entry(cookie,"birthDate",{birthDate:"1985-01-10"});
  const {data:{entry:invited}}=await entry(lead.cookie,"enter");
  assert.equal(invited.status,"invited");
  assert.equal(invited.seatHeld,false);
  const pagePath="/events/"+event.slug+"/enter/"+doubles.id;
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    const split=partner.cookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:partner.cookie.slice(0,split),value:partner.cookie.slice(split+1),secure:true,httpOnly:true}]);
    page.setDefaultTimeout(12000);
    const signedOut=(await request("/passport/entries")).data;
    assert.match(signedOut,/from=passport-entries/);
    assert.match((await request("/join?mode=login&from=passport-entries")).data,/Back to My entries/);
    await page.goto(base+pagePath+"?invite="+encodeURIComponent(invited.invite));
    await page.getByRole("button",{name:"Accept partner invite",exact:true}).click();
    await page.getByText("You have not been charged. Check back here to claim a place if one opens.",{exact:true}).waitFor();
    assert.equal((await entry(withdraw.cookie,"withdraw",{id:withdraw.id})).data.entry.status,"withdrawn");
    await page.getByRole("button",{name:"Refresh status",exact:true}).click();
    await page.getByRole("button",{name:"Claim place",exact:true}).click();
    await page.getByText("Your pair has a spot.",{exact:true}).waitFor();
    await page.goto(base+"/passport/entries");
    await page.getByText(doubles.name,{exact:true}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    const status=(await request("/api/events/entries?"+new URLSearchParams({event:event.slug,division:doubles.id}),{cookie:lead.cookie})).data;
    assert.equal(status.entry.status,"confirmed");
    console.log("Gate B player: partner accepted on mobile, joined the full draw’s waitlist, then claimed the opening for both players.");
  }finally{await browser.close();}
}

export async function verifyGateBHandoff({request,officialCookie,organiser,outsider,query,base,event,doubles,rosterDivision,live,runs}){
  const entries="/api/event-studio/entries";
  const post=(body,status=200)=>request(entries,{cookie:organiser,status,body:{event:event.id,division:rosterDivision.id,...body}});
  const context=globalThis[Symbol.for("__cloudflare-context__")].env;
  context.WPU_EXTERNAL_ROSTER_EVENT_ID=event.id; // Disposable local runtime only.
  const passportFor=async alias=>(await query(`SELECT p.public_player_code AS code FROM wpu_player_profiles p
    JOIN wpu_accounts a ON a.person_id=p.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
    WHERE e.email_normalized=?`,alias+"@solo.wpu.test"))[0].code;
  const search=term=>entries+"?"+new URLSearchParams({event:event.id,division:rosterDivision.id,view:"passport-search",q:term});
  const found=(await request(search("Selected Test Player"),{cookie:organiser})).data.players;
  assert.deepEqual(found,[{name:"Selected Test Player",code:await passportFor("gateb-roster")}]);
  const selectedCode=found[0].code;
  assert.deepEqual((await request(search(selectedCode),{cookie:organiser})).data.players,found);
  await request(search(selectedCode),{cookie:outsider,status:404});
  const csv="first_name,last_name,gender,date_of_birth,player_id,team_id\nImported,Row One,male,,qa-import-1,\nImported,Row Two,male,,qa-import-2,";
  const {data:preview}=await post({action:"preview-external",csv});
  await post({action:"import-external",csv,receipt:preview.receipt});
  const roster=async()=>(await request(entries+"?"+new URLSearchParams({event:event.id,division:rosterDivision.id,view:"external-roster"}),{cookie:organiser})).data;
  await post({action:"save-external",version:(await roster()).version,players:[{firstName:"Manual",lastName:"Test Player",gender:"male",birthDate:""}]});
  await post({action:"save-external",version:(await roster()).version,players:[{selectedPassportCode:selectedCode}]});
  const final=await roster();
  assert.equal(final.entries.length,4);
  assert.ok(final.entries.some(e=>e.label==="Selected Test Player"));
  assert.ok(final.entries.some(e=>e.label==="Manual Test Player"));
  await post({action:"save-external",version:final.version,players:[{selectedPassportCode:selectedCode}]},422);
  assert.equal((await roster()).entries.length,4);
  await post({action:"open",setupRevision:0},409); // A different division can take public entries; this one has the organiser roster.
  console.log("Gate B organiser: CSV, manual and verified Passport entries share one organiser roster. Duplicate entry and mixing public registration into that same division are blocked.");

  const assignment="/api/event-studio/official";
  const assigned=async(cookie=officialCookie)=>(await request(assignment,{cookie})).data.fixtures;
  assert.deepEqual(await assigned(),[]);
  const match=runs.get(doubles.id).state.matches[0];
  await live(doubles,"official-assign",{match:match.id,playerCode:await passportFor("gateb-scorer")});
  assert.deepEqual((await assigned()).map(m=>m.id),[match.id]);
  assert.deepEqual(await assigned(outsider),[]);
  if(process.env.WPU_QA_REFEREE_RALLY==="1"){
    const {verifyRallyPilot}=await import("./referee-rally-http.mjs");
    return verifyRallyPilot({request,event,doubles,match,officialCookie,outsider,live,runs,organiser,base,query});
  }
  const receipt=await verifyOfficialScoring({base,cookie:officialCookie,retryAfterCommit:true});
  assert.equal((await assigned())[0].status,"reported");
  const {data:{run}}=await request("/api/event-studio/run?"+new URLSearchParams({event:event.id,division:doubles.id,entrantKind:"doubles"}),{cookie:organiser});
  runs.set(doubles.id,run);
  assert.equal(run.state.matches.find(m=>m.id===match.id).outcome,undefined);
  const [audit]=await query(`SELECT count(*) AS n FROM wpu_tournament_run_audit WHERE event_id=? AND division_id=?
    AND json_extract(detail_json,'$.kind')='official-report'`,event.id,doubles.id);
  assert.equal(audit.n,1);
  await live(doubles,"score",{match:match.id,officialReceipt:receipt});
  assert.equal((await assigned())[0].status,"verified");
  assert.deepEqual((await assigned())[0].outcome,{kind:"score",a:11,b:7});
  console.log("Gate B passed from entries to a verified score in one fresh Harbour test event. One committed report, one retry, no duplicate. Team scores stay with the organiser.");
}
