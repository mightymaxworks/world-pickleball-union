import { verifyManagedRanked } from "./managed-ranked-http.mjs";
import { verifyManagedHandicap } from "./managed-handicap-http.mjs";
import { evenStartingScores } from "../src/lib/events/starting-score.ts";
import assert from "node:assert/strict";
import { newDivision } from "../src/lib/events/competition.ts";
import { randomUUID } from "node:crypto";
import { emptyDraft, eventSlug } from "../src/lib/events/model.ts";
import { isManagedPilotEvent, firstEndToEndAcceptanceId } from "../src/lib/events/tournament-test-event.ts";
import { verifyManagedBracket } from "./managed-bracket-http.mjs";
import { verifyTeamPhase1 } from "./private-team-phase1-http.mjs";
import { verifyManagedFormats } from "./managed-formats-http.mjs";
import { verifyOrganiserDay } from "./host-onboarding-http.mjs";

const flow="organiser-application",verify="/api/auth/verify-code",app="/workspaces/organiser-application";
const profile={givenName:"New",familyName:"Applicant",country:"SG",locality:"Singapore",gender:"female",adult:true,consent:true};

async function verifyApplicationSignIn({request,signIn,query,seedSignInCode,base}){
  assert.match((await request(app)).data,/Continue with email/);
  const {email,code}=await seedSignInCode("new-applicant");
  const wrong=code==="000000"?"000001":"000000";
  const failed=await request(verify,{body:{email,code:wrong,flow},status:400});
  assert.equal(failed.data.profileRequired,undefined,"Do not reveal account state before valid email verification.");
  const first=await request(verify,{body:{email,code,flow}});
  assert.equal(first.data.profileRequired,true);
  assert.equal(first.header,null);
  assert.equal((await query("SELECT account_id FROM wpu_auth_emails WHERE email_normalized=?",email)).length,0);
  const noConsent=await request(verify,{body:{email,code,flow,...profile,consent:false}});
  assert.equal(noConsent.data.profileRequired,true);
  assert.equal((await query("SELECT account_id FROM wpu_auth_emails WHERE email_normalized=?",email)).length,0);
  const repeat=await request(verify,{body:{email,code,flow,...profile}});
  assert.equal(repeat.data.sessionCreated,true);
  const cookie=repeat.header.split(";")[0];
  const [newUser]=await query("SELECT account_id FROM wpu_auth_emails WHERE email_normalized=?",email);
  const grants=await query("SELECT role FROM wpu_role_assignments WHERE account_id=?",newUser.account_id);
  assert.deepEqual(grants.map(r=>r.role),["member"]);
  assert.match((await request(app,{cookie})).data,/Submit application/);
  assert.deepEqual((await request("/api/event-studio",{cookie})).data.organisations,[]);
  await request(verify,{body:{email,code,flow,...profile},status:400});
  await signIn("returning-applicant","Existing Applicant",80);
  const returning=await seedSignInCode("returning-applicant");
  const [original]=await query("SELECT account_id FROM wpu_auth_emails WHERE email_normalized=?",returning.email);
  const signed=await request(verify,{body:{...returning,flow}});
  assert.equal(signed.data.sessionCreated,true);
  assert.equal(signed.data.profileRequired,undefined);
  const [same]=await query("SELECT account_id FROM wpu_auth_emails WHERE email_normalized=?",returning.email);
  assert.equal(same.account_id,original.account_id);
  if(process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER==="1"){
    const { verifyOrganiserSignInBrowser }=await import("./organiser-signin-browser.mjs");
    await verifyOrganiserSignInBrowser({base,seedSignInCode,app});
  }
  return {cookie};
}

export async function verifyOrganiserApplications({request,signIn,query,staff,seedSignInCode,base,reopen}){
  const host=await verifyApplicationSignIn({request,signIn,query,seedSignInCode,base});
  const other=await signIn("uninvited-applicant","Other Applicant",65);
  const alias=await signIn("linked-applicant","Linked Account Fixture",66);
  const [linked]=await query("SELECT account_id id FROM wpu_auth_emails WHERE email_normalized='linked-applicant@solo.wpu.test'");
  await query(`UPDATE wpu_accounts SET person_id=(SELECT a.person_id FROM wpu_accounts a
    JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized='new-applicant@solo.wpu.test') WHERE id=?`,linked.id);
  const user="/api/workspaces/organiser-application",admin="/api/workspaces/organiser-applications";
  const page="/workspaces/tournament-admin",studio="/api/event-studio";
  const [a]=await query("SELECT account_id id FROM wpu_auth_emails WHERE email_normalized='new-applicant@solo.wpu.test'");
  const form={kind:"organisation",name:"New Operations Test Club",proposal:"One free singles round robin.",revision:0};
  await request(user,{body:form,status:401});
  const enquiry={form_type:"competition",organisation:"Carry-over enquiry",country:"Singapore",name:"Fictional contact",
    email:"new-applicant@solo.wpu.test",interest:"Venue",message:"Fictional proposal to carry forward.",consent:"yes"};
  await request("/api/inquiries",{body:enquiry,status:201});
  await request("/api/inquiries",{body:{...enquiry,organisation:"Unrelated private enquiry",email:"else@solo.wpu.test"},status:201});
  const [own]=await query("SELECT id FROM wpu_inquiries WHERE organisation='Carry-over enquiry'");
  const [foreign]=await query("SELECT id FROM wpu_inquiries WHERE organisation='Unrelated private enquiry'");
  const formPage=(await request(app,{cookie:host.cookie})).data;
  assert.match(formPage,/Carry-over enquiry/);
  assert.doesNotMatch(formPage,/Unrelated private enquiry/);
  await request(user,{cookie:host.cookie,body:{...form,enquiry:foreign.id},status:409});
  await request(user,{cookie:host.cookie,body:{...form,enquiry:own.id}});
  await request(user,{cookie:alias.cookie,body:{...form,name:"Duplicate linked organiser request"}});
  await query(`INSERT INTO wpu_tournament_hosts(account_id,revision,organiser_name,draft_json,state,requested_at)
    VALUES(?,1,'Duplicate earlier first host request',?,'requested',datetime('now'))`,linked.id,JSON.stringify(emptyDraft()));
  assert.match((await request(page,{cookie:staff})).data,/Duplicate linked organiser request/);
  await request(user,{cookie:host.cookie,body:form,status:409});
  assert.match((await request(app,{cookie:host.cookie})).data,/Awaiting review/);
  assert.match((await request(page,{cookie:staff})).data,/New Operations Test Club/);
  assert.doesNotMatch((await request(page,{cookie:other.cookie})).data,/New Operations Test Club/);
  if(base&&process.env.WPU_QA_EVENT_CALL_BROWSER==="1"){
    const {chromium}=await import("playwright");
    const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
    try{
      for(const width of [390,1440]){
        const ctx=await browser.newContext({viewport:{width,height:850}});
        const split=staff.indexOf("=");
        await ctx.addCookies([{url:"https://localhost",name:staff.slice(0,split),value:staff.slice(split+1),secure:true,httpOnly:true}]);
        const screen=await ctx.newPage();
        await screen.goto(base+"/workspaces");
        await screen.getByRole("heading",{name:"Workspaces",exact:true}).waitFor();
        await screen.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        await screen.getByRole("heading",{name:"工作台",exact:true}).waitFor();
        await screen.getByRole("link",{name:/协会.*查找协会并查看公开的入会方式/}).waitFor();
        assert.doesNotMatch(await screen.locator("main").innerText(),/\b(Federations|Open Event Studio|My Passport|Tournament admin|Go straight to the tools you need)\b/);
        await screen.getByRole("link",{name:/赛事管理.*审核并批准赛事主办方申请/}).click();
        await screen.getByRole("heading",{name:"赛事管理",exact:true}).waitFor();
        await screen.getByRole("button",{name:"批准主办方",exact:true}).waitFor();
        assert.doesNotMatch(await screen.locator("main").innerText(),/\b(Needs review|Approved organisers|Competition enquiries|Decision note|Approve organiser|Request changes|Decline)\b/);
        await screen.locator('.wpu-platform-credit[lang="zh-Hans"]').waitFor();
        await screen.getByRole("link",{name:"已批准的主办方",exact:true}).click();
        await screen.getByRole("heading",{name:"已批准的主办方",exact:true}).waitFor();
        assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
        await screen.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
        await screen.getByRole("heading",{name:"Approved organisers",exact:true}).waitFor();
        await ctx.close();
      }
      console.log("Authenticated workspace and reviewer screen: Mandarin navigation, approval controls, selected locale credit and switch-back on mobile and desktop.");
    }finally{await browser.close();}
  }
  assert.deepEqual((await request(studio,{cookie:host.cookie})).data.organisations,[]);
  const decide=(decision,revision,status=200,cookie=staff)=>request(admin,{cookie,status,body:{id:a.id,decision,revision,note:"Fictional pilot review."}});
  await decide("approve",1,403,host.cookie);
  await decide("changes",1);
  assert.match((await request(app,{cookie:host.cookie})).data,/Changes requested/);
  await request(user,{cookie:host.cookie,body:{...form,enquiry:own.id,revision:2}});
  await decide("approve",1,409);
  await decide("approve",3);
  await decide("approve",3,409);
  const {organisations,events}=(await request(studio,{cookie:host.cookie})).data;
  assert.equal(organisations.length,1);
  assert.deepEqual(events,[]);
  assert.match((await request(app,{cookie:host.cookie})).data,/Your workspace is ready/);
  const studioHome=(await request("/event-studio?workspace=mine",{cookie:host.cookie})).data;
  assert.match(studioHome,/Your events/);
  assert.match(studioHome,/Create your first tournament/);
  assert.doesNotMatch(studioHome,/Community events/);
  const needsReview=(await request(page+"?view=review",{cookie:staff})).data;
  assert.match(needsReview,/No organiser applications waiting/);
  assert.doesNotMatch(needsReview,/Event Studio access active|Unrelated private enquiry|Duplicate linked organiser request/);
  const adminPage=(await request(page+"?view=approved",{cookie:staff})).data;
  assert.match(adminPage,/Approved organisers/);
  assert.match(adminPage,/Event Studio access active/);
  assert.match(adminPage,/New Operations Test Club/);
  assert.doesNotMatch(adminPage,/Duplicate linked organiser request|Duplicate earlier first host request|Carry-over enquiry/);
  assert.doesNotMatch(adminPage,/Unrelated private enquiry/);
  const enquiries=(await request(page+"?view=enquiries",{cookie:staff})).data;
  assert.match(enquiries,/Unrelated private enquiry/);
  assert.doesNotMatch(enquiries,/Carry-over enquiry|Event Studio access active/);
  assert.doesNotMatch((await request(page+"?view=approved",{cookie:other.cookie})).data,/New Operations Test Club/);
  if(process.env.WPU_QA_PILOT_BROWSER==="1"||process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER==="1"){
    const {verifyGuidedPilotBrowser}=await import("./guided-pilot-browser.mjs");
    await verifyGuidedPilotBrowser({base,host,staff});
  }
  if(base&&process.env.WPU_QA_MULTI_DIVISION_BROWSER==="1"){
    const {verifyMultiDivisionSetupBrowser}=await import("./guided-pilot-browser.mjs");
    await verifyMultiDivisionSetupBrowser({base,host});
  }
  assert.match((await request(app,{cookie:alias.cookie})).data,/Organiser approval already exists/);
  await request(admin,{cookie:staff,status:409,body:{id:linked.id,revision:1,decision:"approve",note:"Cannot approve a duplicate."}});
  const [kept]=await query("SELECT state FROM wpu_organiser_application_audit WHERE account_id=? AND revision=1",linked.id);
  assert.equal(kept.state,"requested","duplicate history is retained");
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  env.WPU_SELF_SERVE_HOSTING_ENABLED="true";
  const legacy="/api/workspaces/tournament-admin";
  assert.deepEqual((await request(legacy,{cookie:staff})).data.hosts,[]);
  await request(legacy,{cookie:staff,status:409,body:{id:linked.id,revision:1,decision:"approve",note:"Cannot approve an earlier duplicate."}});
  delete env.WPU_SELF_SERVE_HOSTING_ENABLED;
  const audit=await query("SELECT state FROM wpu_organiser_application_audit WHERE account_id=? ORDER BY revision",a.id);
  assert.deepEqual(audit.map(x=>x.state),["requested","changes","requested","approved"]);

  const fields={title:"Verified Organiser Pilot Singles",date:new Date(Date.now()+9*86400000).toISOString().slice(0,10),venue:"Fictional Courts",timezone:"Asia/Singapore"};
  const draft={...emptyDraft(),...fields};
  const draftWithWrongFormat={...draft,divisions:[{...newDivision("team",randomUUID(),[]),format:"pools",name:"Team One"},{...newDivision("team",randomUUID(),[]),format:"pools",name:"Team Two"}]};
  const create=(d,cookie=host.cookie,status=201)=>request(studio,{cookie,status,body:{action:"create",organisation:organisations[0].id,draft:d}});
  await create(draft,other.cookie,404);
  if(process.env.WPU_QA_SEVEN_COURT_NATIVE==="1"){
    assert.equal(process.env.WPU_QA_NATIVE_D1,"1","Seven-court integration requires disposable native D1.");
    const divisions=["mens-singles","womens-singles"].map(kind=>({...newDivision(kind,randomUUID(),[]),format:"round-robin",capacity:8}));
    const {data:{event}}=await create({...draft,title:"Fictional seven-court integration",divisions});
    assert.ok(isManagedPilotEvent(event.id));
    const {verifySevenCourtIntegration}=await import("./seven-court-integration-http.mjs");
    await verifySevenCourtIntegration({request,signIn,query,host,event,divisions,base});
    return {cookie:host.cookie,eventId:event.id,eventSlug:event.slug};
  }
  if(process.env.WPU_QA_SPORTING_16==="1"){
    const division={...newDivision("singles",randomUUID(),[]),name:"16-player sporting bracket",format:"single-elimination",capacity:16};
    // Isolated native D1 only: reuse the exact new opted-in acceptance UUID to
    // exercise the existing-draft exception through the complete sporting journey.
    // No production request or real event data is involved in this fixture.
    const acceptanceDraft={...draft,title:"Isolated 16-player sporting bracket",divisions:[division]};
    const acceptanceSlug=eventSlug(acceptanceDraft.title,firstEndToEndAcceptanceId);
    await query("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES(?,?,?,?,?)",
      firstEndToEndAcceptanceId,organisations[0].id,acceptanceSlug,JSON.stringify(acceptanceDraft),a.id);
    const event=(await request(studio,{cookie:host.cookie})).data.events.find(item=>item.id===firstEndToEndAcceptanceId);
    assert.ok(event);
    assert.equal(event.publishedRevision,null);
    await request(studio,{cookie:other.cookie,status:404,body:{action:"publish",id:event.id,revision:event.revision}});
    assert.ok(isManagedPilotEvent(event.id));
    assert.ok(!["6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","efe4f8c4-dbef-4cef-9dcb-8b04e924d732"].includes(event.id));
    await verifyManagedBracket({request,signIn,query,host,event,division,players:16});
    const directory=(await request("/events")).data;
    assert.doesNotMatch(directory,/Isolated 16-player sporting bracket/,"Acceptance pilot must remain off the public calendar.");
    return {cookie:host.cookie,eventId:event.id,eventSlug:event.slug};
  }
  const {data:{event}}=await create(draft);
  assert.equal(isManagedPilotEvent(event.id),true);
  assert.equal(event.publishedRevision,null);
  await request("/events/"+event.slug,{status:404});
  const {data:{event:wrong}}=await create(draftWithWrongFormat);
  await request(studio,{cookie:host.cookie,status:422,body:{action:"publish",id:wrong.id,revision:wrong.revision}});
  const {data:{event:badDraw}}=await create({...draft,divisions:[{...newDivision("womens-singles",randomUUID(),[]),format:"double-elimination",capacity:65}]});
  await request(studio,{cookie:host.cookie,status:422,body:{action:"publish",id:badDraw.id,revision:badDraw.revision}});
  const {data:{event:mens}}=await create({...draft,divisions:[{...newDivision("mens-singles",randomUUID(),[]),format:"round-robin"}]});
  await request(studio,{cookie:host.cookie,body:{action:"publish",id:mens.id,revision:mens.revision}});
  const [otherId]=await query(`SELECT a.id,p.public_player_code code FROM wpu_accounts a
    JOIN wpu_player_profiles p ON p.person_id=a.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
    WHERE e.email_normalized='uninvited-applicant@solo.wpu.test'`);
  await request(user,{cookie:other.cookie,body:{...form,enquiry:own.id},status:409});
  await request(user,{cookie:other.cookie,body:{...form,name:"Separate applicant"}});
  await request(admin,{cookie:staff,body:{id:otherId.id,revision:1,decision:"decline",note:"Fictional decline."}});
  assert.match((await request(app,{cookie:other.cookie})).data,/Application declined/);
  assert.deepEqual((await request(studio,{cookie:other.cookie})).data.organisations,[]);
  if(base&&process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER==="1")await (await import("./pa-pilot-http.mjs")).verifyPaPilot({request,host,outsider:other,base});
  await verifyOrganiserDay({request,signIn,query,host,event,fields,managed:true,category:"womens-singles",base:process.env.WPU_QA_EVENT_CALL_BROWSER==="1"?base:undefined});
  const pooledFields={...fields,title:"Pools Only Singles Trial"};
  const {data:{event:pooled}}=await create({...draft,...pooledFields});
  await verifyOrganiserDay({request,signIn,query,host,event:pooled,fields:pooledFields,managed:true,poolCount:2,base});
  if(base&&process.env.WPU_QA_FLEXIBLE_SCORING_BROWSER==="1"){
    const scoringFields={...fields,title:"Flexible Scoring Trial"};
    const {data:{event:scoring}}=await create({...draft,...scoringFields});
    await verifyOrganiserDay({request,signIn,query,host,event:scoring,fields:scoringFields,managed:true,poolCount:2,base,scoringTrial:true});
  }
  if(base&&process.env.WPU_QA_COMPLETED_RESULTS_BROWSER==="1"){
    const resultFields={...fields,title:"Completed Results Trial"};
    const {data:{event:trial}}=await create({...draft,...resultFields});
    await verifyOrganiserDay({request,signIn,query,host,event:trial,fields:resultFields,managed:true,poolCount:2,base,resultTrial:true});
  }
  if(base&&process.env.WPU_QA_ORGANISER_SIGNIN_BROWSER==="1"){
    const inlineFields={...fields,title:"Thirteen-entry pool editing trial"};
    const {data:{event:inline}}=await create({...draft,...inlineFields});
    await verifyOrganiserDay({request,signIn,query,host,event:inline,fields:inlineFields,managed:true,poolCount:4,base,inlineTrial:true});
  }
  const singles={...newDivision("singles",randomUUID(),[]),format:"round-robin",capacity:8};
  const doubles={...newDivision("mixed",randomUUID(),[]),format:"pools",capacity:8};
  const {data:{event:multi}}=await create({...draft,title:"Multi-format organiser pilot",divisions:[singles,doubles]});
  await verifyManagedFormats({request,signIn,query,host,event:multi,singles,doubles,base});
  if(process.env.WPU_QA_GUIDED_COURT_PLANNER==="1"){
    const plannerSingles={...singles,id:randomUUID()}, plannerDoubles={...doubles,id:randomUUID()};
    const {data:{event:planner}}=await create({...draft,title:"Multi-format organiser pilot · Court planner",divisions:[plannerSingles,plannerDoubles]});
    await verifyManagedFormats({request,signIn,query,host,event:planner,singles:plannerSingles,doubles:plannerDoubles,base,plannerTrial:true});
  }
  const bracket={...newDivision("singles",randomUUID(),[]),format:"single-elimination",capacity:8};
  const {data:{event:knockout}}=await create({...draft,title:"Managed Knockout Trial",divisions:[bracket]});
  await verifyManagedBracket({request,signIn,query,host,event:knockout,division:bracket});
  const doubleBracket={...bracket,id:randomUUID(),format:"double-elimination"};
  const {data:{event:doubleKnockout}}=await create({...draft,title:"Managed Double Elimination Trial",divisions:[doubleBracket]});
  await verifyManagedBracket({request,signIn,query,host,event:doubleKnockout,division:doubleBracket});
  const startingScore={...evenStartingScores(),gameTo:15};
  startingScore.matchups.womenMen={ahead:"women",points:3};
  const handicap={...newDivision("doubles",randomUUID(),[]),capacity:8,format:"round-robin",startingScore};
  const {data:{event:handicapEvent}}=await create({...draft,title:"Managed Handicap Trial",divisions:[handicap]});
  await verifyManagedHandicap({request,signIn,query,host,event:handicapEvent,division:handicap});
  const ranked={...newDivision("mens-doubles",randomUUID(),[]),capacity:8,format:"round-robin",
    entry:{mode:"ranking",track:"mens-doubles",minimum:100,cutoffDate:"2026-01-01"}};
  const {data:{event:rankedEvent}}=await create({...draft,title:"Managed Ranking Cutoff Trial",divisions:[ranked]});
  await verifyManagedRanked({request,signIn,query,host,event:rankedEvent,division:ranked});
  const team={...newDivision("team",randomUUID(),[]),format:"pools",name:"Managed Team Trial"};
  const {data:{event:teamEvent}}=await create({...draft,timezone:"UTC",title:"Managed Team Testing",divisions:[team]});
  const teamApi="/api/event-studio/private-team";
  await request(teamApi,{cookie:other.cookie,status:404,body:{event:teamEvent.id,action:"create",revision:0}});
  await request(studio,{cookie:host.cookie,body:{action:"publish",id:teamEvent.id,revision:teamEvent.revision}});
  await request(studio+"/run",{cookie:host.cookie,status:404,body:{event:teamEvent.id,action:"seed-harbour-courts",confirmed:true}});
  const RealDate=globalThis.Date;
  let virtual=RealDate.now();
  class TestDate extends RealDate{
    constructor(...args){super(...(args.length?args:[virtual]));}
    static now(){return virtual;}
  }
  globalThis.Date=TestDate;
  try{
    await verifyTeamPhase1({request,signIn,query,reopen,organiser:host.cookie,managedEvent:teamEvent,base,
      clockControl:{set:value=>{virtual=RealDate.parse(value);},advance:mins=>{virtual+=mins*60000;}}},teamEvent.id);
  }finally{globalThis.Date=RealDate;}
  console.log("Verified email-first sign-in and registration, open applications for verified accounts, matched enquiry, explicit approval, and an unlisted singles lifecycle.");
  return {cookie:host.cookie, eventId:event.id, eventSlug:event.slug};
}

