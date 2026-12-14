import assert from "node:assert/strict";
import { newDivision } from "../src/lib/events/competition.ts";
import { randomUUID } from "node:crypto";
import { emptyDraft } from "../src/lib/events/model.ts";
import { isManagedPilotEvent } from "../src/lib/events/tournament-test-event.ts";
import { verifyOrganiserDay } from "./host-onboarding-http.mjs";

export async function verifyOrganiserApplications({request,signIn,query,staff}){
  const [host,other]=await Promise.all([signIn("pilot-applicant","Pilot Applicant",63),signIn("uninvited-applicant","Other Applicant",65)]);
  const user="/api/workspaces/organiser-application",admin="/api/workspaces/organiser-applications",app="/workspaces/organiser-application";
  const page="/workspaces/tournament-admin",studio="/api/event-studio";
  const [a]=await query(`SELECT p.public_player_code code,a.id FROM wpu_accounts a JOIN wpu_player_profiles p ON p.person_id=a.person_id
   JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized='pilot-applicant@solo.wpu.test'`);
  assert.match((await request(app,{cookie:host.cookie})).data,/by invitation during the pilot/);
  const form={kind:"organisation",name:"New Operations Test Club",proposal:"One free singles round robin.",revision:0};
  await request(user,{cookie:host.cookie,body:form,status:409});
  await request(admin,{cookie:other.cookie,body:{action:"invite",passport:a.code},status:403});
  await request(admin,{cookie:staff,body:{action:"invite",passport:a.code}});
  await request(admin,{cookie:staff,body:{action:"invite",passport:a.code},status:409});
  const enquiry={form_type:"competition",organisation:"Carry-over enquiry",country:"Singapore",name:"Fictional contact",
    email:"pilot-applicant@solo.wpu.test",interest:"Venue",message:"Fictional proposal to carry forward.",consent:"yes"};
  await request("/api/inquiries",{body:enquiry,status:201});
  await request("/api/inquiries",{body:{...enquiry,organisation:"Unrelated private enquiry",email:"else@solo.wpu.test"},status:201});
  const [own]=await query("SELECT id FROM wpu_inquiries WHERE organisation='Carry-over enquiry'");
  const [foreign]=await query("SELECT id FROM wpu_inquiries WHERE organisation='Unrelated private enquiry'");
  const formPage=(await request(app,{cookie:host.cookie})).data;
  assert.match(formPage,/Carry-over enquiry/);
  assert.doesNotMatch(formPage,/Unrelated private enquiry/);
  await request(user,{cookie:host.cookie,body:{...form,enquiry:foreign.id},status:409});
  await request(user,{cookie:host.cookie,body:{...form,enquiry:own.id}});
  await request(user,{cookie:host.cookie,body:form,status:409});
  assert.match((await request(app,{cookie:host.cookie})).data,/Awaiting review/);
  assert.match((await request(page,{cookie:staff})).data,/New Operations Test Club/);
  assert.doesNotMatch((await request(page,{cookie:other.cookie})).data,/New Operations Test Club/);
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
  const audit=await query("SELECT state FROM wpu_organiser_application_audit WHERE account_id=? ORDER BY revision",a.id);
  assert.deepEqual(audit.map(x=>x.state),["requested","changes","requested","approved"]);

  const fields={title:"Verified Organiser Pilot Singles",date:new Date(Date.now()+9*86400000).toISOString().slice(0,10),venue:"Fictional Courts",timezone:"Asia/Singapore"};
  const draft={...emptyDraft(),...fields};
  const draftWithWrongFormat={...draft,divisions:[newDivision("doubles",randomUUID(),[])]};
  const create=(d,cookie=host.cookie,status=201)=>request(studio,{cookie,status,body:{action:"create",organisation:organisations[0].id,draft:d}});
  await create(draft,other.cookie,404);
  const {data:{event}}=await create(draft);
  assert.equal(isManagedPilotEvent(event.id),true);
  assert.equal(event.publishedRevision,null);
  await request("/events/"+event.slug,{status:404});
  const {data:{event:wrong}}=await create(draftWithWrongFormat);
  await request(studio,{cookie:host.cookie,status:422,body:{action:"publish",id:wrong.id,revision:wrong.revision}});
  const [otherId]=await query(`SELECT a.id,p.public_player_code code FROM wpu_accounts a
    JOIN wpu_player_profiles p ON p.person_id=a.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
    WHERE e.email_normalized='uninvited-applicant@solo.wpu.test'`);
  await request(admin,{cookie:staff,body:{action:"invite",passport:otherId.code}});
  await request(user,{cookie:other.cookie,body:{...form,enquiry:own.id},status:409});
  await request(user,{cookie:other.cookie,body:{...form,name:"Separate applicant"}});
  await request(admin,{cookie:staff,body:{id:otherId.id,revision:1,decision:"decline",note:"Fictional decline."}});
  assert.match((await request(app,{cookie:other.cookie})).data,/Application declined/);
  assert.deepEqual((await request(studio,{cookie:other.cookie})).data.organisations,[]);
  await verifyOrganiserDay({request,signIn,query,host,event,fields,managed:true});
  console.log("Verified separate application, existing enquiry opt-in, scoped workspace approval, no automatic event and an unlisted singles lifecycle without environment flags.");
}
