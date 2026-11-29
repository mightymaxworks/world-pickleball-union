import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { newDivision } from "../src/lib/events/competition.ts";
import { changeEvent,createEvent } from "../src/lib/events/service.ts";
import { acceptEntry,claimOffer,entriesReady,entryFor,entryPlayer,invitation,openRegistration,organiserEntryList,rehearsalRoster,
  organiserRegistrationSetup,organiserRegistrations,playerEntries,publicRegistration,registrationFor,registrationSetupReady,resetUnusedRegistration,saveBirthDate,saveRegistrationSetup,saveRegistrationSetups,setRegistrationPaused,startEntry,withdrawEntry } from "../src/lib/entries/service.ts";
import { checkoutConfig,processWebhook,settleCheckout,startCheckout,verifiedWebhook } from "../src/lib/entries/checkout.ts";
import { entryReturnPath,feeUnit,meetsMinimumAge,parseRegistrationInput,parseRegistrationSetup,toMinorUnits,validBirthDate } from "../src/lib/entries/model.ts";
import { registrationStage, setupBlocker } from "../src/lib/entries/workspace.ts";

const binding=Symbol.for("__cloudflare-context__");
const current=()=>Math.floor(Date.now()/1000);
const payload=(amount=0)=>({closesAt:current()+86400,amount,currency:"SGD",terms:"Contact the organiser before the draw.",contact:"events@example.com"});
const cfg={secret:"sk_test_not_a_secret",signing:"whsec_demo",host:"wpu",live:false,origin:"https://wpu-checkout.example"};
function fixture(t){
  const db=new DatabaseSync(":memory:");
  for(const schema of ["identity-foundation","passwordless-auth","passwordless-auth-v2","passwordless-auth-v3","event-studio","event-sanction","event-entries","event-registration-setup"]){
    const name=schema.includes("-v")?schema:schema+"-v1";
    db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8"));
  }
  globalThis[binding]={env:{WPU_DB:{prepare:q=>({bind:(...params)=>({all:async()=>({results:db.prepare(q).all(...params)})})})}}};
  t.after(()=>{db.close();delete globalThis[binding];});
  db.exec("INSERT INTO wpu_organisations(id,name,status) VALUES('wpu','WPU','verified'),('other','Other','verified')");
  for(let i=1;i<=9;i++){
    db.prepare("INSERT INTO wpu_persons(id,display_name,birth_date,gender) VALUES(?,?,?,?)")
      .run("p"+i,"Player "+i,i===9?null:"1990-05-10",i%2===1?"female":"male");
    db.prepare("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)").run("a"+i,"p"+i,"a"+i);
    db.prepare("INSERT INTO wpu_player_profiles(person_id,public_player_code) VALUES(?,?)").run("p"+i,"WPU-P"+i);
    db.prepare("INSERT INTO wpu_auth_emails(email_normalized,account_id,verified_at) VALUES(?,?,?)").run("p"+i+"@example.com","a"+i,"2026-01-01");
  }
  db.exec("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('org','a1','organiser','organisation','wpu'),('outside','a8','organiser','organisation','other')");
  return db;
}
async function create(division,amount=0){
  const draft={title:"WPU Test Tournament",date:new Date(Date.now()+8*86400000).toISOString().slice(0,10),timezone:"Asia/Singapore",
    venue:"Test courts",description:"",activities:[],divisions:[{...division,capacity:2}]};
  const event=await createEvent("a1","wpu",draft);
  assert.equal((await changeEvent("a1",event.id,event.revision,"publish")).status,"ok");
  assert.equal(await openRegistration("a1",event.id,division.id,payload(amount),amount?cfg.host:null),"ok");
  const context=await registrationFor(event.slug,division.id);
  return {draft,event,context};
}
const player=i=>entryPlayer("a"+i);

test("the workspace separates publishing, setup readiness and live registration status",()=>{
 const now=Date.parse("2027-04-16T00:00:00Z");
 const page={date:"2027-04-17",timezone:"Asia/Singapore",publishedCurrent:false,payments:false};
 const settings={closesAt:Date.parse("2027-04-17T15:50:00Z")/1000,contact:"event@example.com",terms:"",currency:"SGD",amount:0};
 const state=(extra={})=>registrationStage({settings,page,now,...extra});
 assert.equal(state({settings:undefined}).stage,"new");
 assert.equal(state({settings:{...settings,closesAt:null}}).stage,"incomplete");
 assert.equal(state().stage,"saved");
 assert.equal(state({page:{...page,publishedCurrent:true}}).stage,"ready");
 assert.equal(state({unavailable:"Team entries unavailable."}).stage,"unavailable");
 assert.equal(state({settings:{...settings,amount:1000,terms:"Contact the organiser."}}).stage,"blocked");
 assert.match(setupBlocker({...settings,closesAt:Date.parse("2027-04-17T16:10:00Z")/1000},page,now),/on or before/);
 const live={divisionId:"a",name:"Open Singles",kind:"singles",capacity:16,closesAt:settings.closesAt,
   accepting:true,ended:false,contact:settings.contact,terms:"",fee:{currency:"SGD",amount:0}};
 assert.equal(state({settings:undefined,live}).stage,"open");
 assert.equal(state({live:{...live,accepting:false}}).stage,"paused");
 assert.equal(state({live:{...live,accepting:false,ended:true}}).stage,"closed");
});

test("bulk setup is private, scoped and all-or-nothing even with an existing setup",async t=>{
 fixture(t);
 const date=new Date(Date.now()+8*86400000).toISOString().slice(0,10);
 const men=newDivision("mens-singles",crypto.randomUUID(),[]), mixed=newDivision("mixed",crypto.randomUUID(),[]);
 const event=await createEvent("a1","wpu",{title:"Bulk day",date,timezone:"Asia/Singapore",venue:"Test courts",description:"",activities:[],divisions:[men,mixed]});
 const changes=[{divisionId:men.id,revision:0,settings:payload(3000)},{divisionId:mixed.id,revision:0,settings:payload(6000)}];
 assert.equal(await saveRegistrationSetups("a8",event.id,event.revision,changes),null);
 assert.equal(await saveRegistrationSetups("a1",event.id,event.revision,[changes[0],{...changes[1],revision:1}]),null);
 assert.deepEqual(await organiserRegistrationSetup("a1",event.id),[]);
 const saved=await saveRegistrationSetups("a1",event.id,event.revision,changes);
 assert.equal(saved.length,2);
 assert.deepEqual(await publicRegistration(event.slug),[]);
 assert.equal(await saveRegistrationSetups("a1",event.id,event.revision,[{...changes[0],revision:1,settings:payload()},changes[1]]),null);
 assert.deepEqual((await organiserRegistrationSetup("a1",event.id)).map(s=>s.settings.amount).sort((a,b)=>a-b),[3000,6000]);
 assert.equal((await changeEvent("a1",event.id,event.revision,"publish")).status,"ok");
 assert.deepEqual(await publicRegistration(event.slug),[]);
 const staging=saved.find(s=>s.divisionId===men.id);
 assert.equal(await openRegistration("a1",event.id,men.id,staging.settings,cfg.host,staging.revision),"ok");
 assert.equal(await saveRegistrationSetups("a1",event.id,event.revision,changes.map(c=>({...c,revision:1,settings:payload()}))),null);
 assert.deepEqual((await organiserRegistrationSetup("a1",event.id)).map(s=>s.settings.amount).sort((a,b)=>a-b),[3000,6000]);
});

test("singles categories use solo entries and require the correct category and age",async t=>{
 const db=fixture(t);
 const div=newDivision("womens-singles",crypto.randomUUID(),[]);
 const {context}=await create({...div,minimumAge:35},2500);
 const before=new Date(context.eventDate+"T00:00:00Z");
 before.setUTCFullYear(before.getUTCFullYear()-35);
 const atCutoff=before.toISOString().slice(0,10);
 before.setUTCDate(before.getUTCDate()+2);
 const tooYoung=before.toISOString().slice(0,10);
 db.prepare("UPDATE wpu_persons SET birth_date=? WHERE id IN ('p1','p2')").run(atCutoff);
 db.prepare("UPDATE wpu_persons SET birth_date=? WHERE id='p3'").run(tooYoung);
 assert.equal(context.kind,"womens-singles");
 assert.equal(feeUnit(context.kind),"per player");
 assert.equal(await startEntry(context,await player(2)),"ineligible");
 assert.equal(await startEntry(context,await player(3)),"ineligible");
 // The database uses the Passport even if a profile was changed after it was read.
 assert.equal(await startEntry(context,{...await player(2),gender:"female"}),"unavailable");
 assert.equal(await startEntry(context,await player(1)),"ok");
 const entry=await entryFor(context,"p1");
 assert.equal(entry.kind,"womens-singles");
 assert.equal(entry.status,"ready");
 assert.equal(entry.invite,undefined);
 const men=await create(newDivision("mens-singles",crypto.randomUUID(),[]));
 assert.equal(await startEntry(men.context,await player(1)),"ineligible");
 assert.equal(await startEntry(men.context,await player(2)),"ok");
 assert.equal((await playerEntries("p2"))[0].kind,"mens-singles");
 assert.equal(meetsMinimumAge("2000-02-29","2035-02-28",35),false);
 assert.equal(meetsMinimumAge("2000-02-29","2035-03-01",35),true);
});

test("minimum age applies to both doubles partners",async t=>{
 const db=fixture(t);
 const {context}=await create({...newDivision("mixed",crypto.randomUUID(),[]),minimumAge:35});
 db.exec("UPDATE wpu_persons SET birth_date='2005-01-01' WHERE id='p2'; UPDATE wpu_persons SET birth_date='1970-01-01' WHERE id IN ('p1','p4')");
 assert.equal(await startEntry(context,await player(1)),"ok");
 const invite=(await entryFor(context,"p1")).invite;
 assert.equal(await acceptEntry(context,await player(2),invite),"ineligible");
 assert.equal(await acceptEntry(context,await player(4),invite),"ok");
});

test("entry routing, minor units and DOB are narrowly validated",()=>{
 const id=crypto.randomUUID(),code="a".repeat(48);
 assert.equal(toMinorUnits("80.10"),8010);
 assert.equal(toMinorUnits("0.005"),null);
 assert.equal(parseRegistrationInput(payload(49)),null);
 assert.equal(parseRegistrationInput(payload(500)).amount,500);
 assert.equal(entryReturnPath("test-draw",id,code),"/events/test-draw/enter/"+id+"?invite="+code);
 assert.equal(entryReturnPath("//example.com",id,undefined),null);
 assert.equal(validBirthDate("2026-02-30"),false);
 assert.equal(validBirthDate("2025-01-01",Date.parse("2026-03-01")),true);
});

test("organisers prepare registration privately, then publish and open in separate steps",async t=>{
  fixture(t);
  assert.equal(await registrationSetupReady(),true);
  const div=newDivision("singles",crypto.randomUUID(),[]);
  const details={title:"Private settings",date:new Date(Date.now()+8*86400000).toISOString().slice(0,10),timezone:"Asia/Singapore",
    venue:"Test courts",description:"",activities:[],divisions:[{...div,capacity:2}]};
  const event=await createEvent("a1","wpu",details);
  const partial=parseRegistrationSetup({...payload(),closesAt:null,amount:null,contact:""});
  assert.ok(partial);
  assert.equal(parseRegistrationInput(partial),null);
  assert.equal(await saveRegistrationSetup("a8",event.id,event.revision,div.id,0,partial),null);
  const prepared=await saveRegistrationSetup("a1",event.id,event.revision,div.id,0,partial);
  assert.equal(prepared.revision,1);
  assert.deepEqual(await organiserRegistrationSetup("a8",event.id),[]);
  assert.deepEqual(await organiserRegistrationSetup("a1",event.id),[prepared]);
  assert.deepEqual(await publicRegistration(event.slug),[]);
  assert.equal(await openRegistration("a1",event.id,div.id,payload(),null,1),"missing");
  assert.equal((await changeEvent("a1",event.id,event.revision,"publish")).status,"ok");
  assert.deepEqual(await publicRegistration(event.slug),[]);
  const revised=await saveRegistrationSetup("a1",event.id,event.revision,div.id,1,payload(500));
  assert.equal(revised.revision,2);
  assert.equal(await saveRegistrationSetup("a1",event.id,event.revision,div.id,1,payload()),null);
  assert.equal(await openRegistration("a1",event.id,div.id,revised.settings,null,2),"payments");
  assert.equal(await openRegistration("a1",event.id,div.id,revised.settings,cfg.host,1),"conflict");
  assert.equal(await openRegistration("a1",event.id,div.id,revised.settings,cfg.host,2),"ok");
  assert.equal((await publicRegistration(event.slug))[0].fee.amount,500);
  assert.equal(await saveRegistrationSetup("a1",event.id,event.revision,div.id,2,payload()),null);
});

test("free singles can fill, waitlist and offer the next place without duplicating a player",async t=>{
 fixture(t);
 assert.equal(await entriesReady(),true);
 const div=newDivision("singles",crypto.randomUUID(),[]);
 const {event,context}=await create(div);
 const p1=await player(1),p2=await player(2),p3=await player(3),p4=await player(4);
 assert.equal(await startEntry(context,p1),"ok");
 assert.equal(await startEntry(context,p1),"unavailable");
 await Promise.all([p2,p3,p4].map(p=>startEntry(context,p)));
 const p2Entry=await entryFor(context,p2.id), p3Entry=await entryFor(context,p3.id),p4Entry=await entryFor(context,p4.id);
 const entries=[p2Entry,p3Entry,p4Entry];
 assert.equal(entries.filter(x=>x.status==="confirmed").length,1);
 assert.equal(entries.filter(x=>x.status==="waitlisted").length,2);
 const organiser=await organiserRegistrations("a1",event.id);
 assert.equal(organiser[0].counts.confirmed,2);
 assert.deepEqual(await organiserRegistrations("a8",event.id),[]);
 assert.equal((await organiserEntryList("a1",event.id,div.id,0)).items.length,4);
 assert.deepEqual((await organiserEntryList("a8",event.id,div.id,0)).items,[]);
 const roster=await rehearsalRoster("a1",event.id);
 assert.ok(roster.entries.length>0);
 assert.ok(roster.entries.every(e=>e.players.length===1&&e.players.every(p=>Number.isInteger(p.id))));
 assert.deepEqual(await rehearsalRoster("a8",event.id),{entries:[],pending:0});
 const e1=await entryFor(context,p1.id);
 assert.equal(await withdrawEntry(context,p4.id,e1.id),false);
 assert.equal(await withdrawEntry(context,p1.id,e1.id),true);
 const offered=(await Promise.all([p2,p3,p4].map(p=>entryFor(context,p.id)))).find(e=>e.status==="offered");
 assert.ok(offered);
 const e=entries.findIndex(e=>e.id===offered.id);
 assert.equal(await claimOffer(context,[p2,p3,p4][e].id,offered.id),true);
 assert.equal((await entryFor(context,[p2,p3,p4][e].id)).status,"confirmed");
 assert.equal(await setRegistrationPaused("a1",event.id,div.id,true),true);
 assert.equal((await publicRegistration(event.slug))[0].accepting,false);
 assert.equal(await startEntry(context,await player(5)),"unavailable");
 assert.equal(await setRegistrationPaused("a8",event.id,div.id,false),false);
 assert.equal(await setRegistrationPaused("a1",event.id,div.id,false),true);
 assert.equal((await playerEntries(p1.id))[0].status,"withdrawn");
});

test("a doubles partner must consent, satisfy the category, and cannot appear on two entries",async t=>{
 const db=fixture(t);
 const div=newDivision("mixed",crypto.randomUUID(),[]);
 const {context}=await create(div);
 const p1=await player(1),p2=await player(2),p3=await player(3),p4=await player(4);
 assert.equal(await startEntry(context,p1),"ok");
 const e=await entryFor(context,p1.id);
 assert.equal(e.status,"invited");
 assert.equal(e.seatHeld,true);
 assert.equal(e.canPay,false);
 assert.equal(await invitation(context,e.invite),p1.name);
 assert.equal(await acceptEntry(context,p3,e.invite),"ineligible");
 assert.equal(await acceptEntry(context,p1,e.invite),"unavailable");
 assert.equal(await acceptEntry(context,p2,e.invite),"ok");
 assert.equal(await acceptEntry(context,p4,e.invite),"unavailable");
 assert.equal((await entryFor(context,p1.id)).status,"confirmed");
 assert.equal((await entryFor(context,p2.id)).role,"partner");
 assert.equal(await startEntry(context,p2),"unavailable");
 assert.equal(await startEntry(context,p3),"ok");
 const hold=await entryFor(context,p3.id);
 db.prepare("UPDATE wpu_event_entries SET hold_until=? WHERE id=?").run(current()-1,hold.id);
 assert.equal(await invitation(context,hold.invite),null);
 assert.equal(await acceptEntry(context,p4,hold.invite),"unavailable");
 assert.equal((await entryFor(context,p3.id)).status,"expired");
 assert.equal(await startEntry(context,await player(9)),"ineligible");
 assert.equal(await saveBirthDate("a9","1994-02-27"),true);
 assert.equal(await startEntry(context,await player(9)),"ok");
 assert.equal(await saveBirthDate("a9","1995-03-01"),true);
 assert.equal(db.prepare("SELECT birth_date FROM wpu_persons WHERE id='p9'").get().birth_date,"1994-02-27");
});

test("opening registration locks the published division, not the entire event programme",async t=>{
 fixture(t);
 const division=newDivision("doubles",crypto.randomUUID(),[]);
 const {event,draft,context}=await create(division);
 assert.equal(await openRegistration("a8",event.id,division.id,payload(),null),"missing");
 assert.equal((await changeEvent("a1",event.id,1,"save",{...draft,description:"Updated introduction"})).status,"ok");
 assert.equal((await changeEvent("a1",event.id,2,"publish")).status,"ok");
 assert.equal((await changeEvent("a1",event.id,2,"save",{...draft,divisions:[{...division,capacity:64}]})).status,"ok");
 assert.equal((await changeEvent("a1",event.id,3,"publish")).status,"invalid");
 assert.equal((await changeEvent("a1",event.id,3,"unpublish")).status,"invalid");
 assert.equal(await startEntry(context,await player(1)),"ok");
 assert.equal(await setRegistrationPaused("a1",event.id,division.id,true),true);
 assert.equal((await changeEvent("a1",event.id,3,"unpublish")).status,"invalid");
});

test("either doubles player can cover the fee but only one checkout can fulfil an entry",async t=>{
 fixture(t);
 const division=newDivision("doubles",crypto.randomUUID(),[]);
 const {context,event}=await create(division,8000);
 const p1=await player(1),p2=await player(2);
 assert.equal((await openRegistration("a1",event.id,division.id,payload(9000),"other")),"payments");
 assert.equal(await startEntry(context,p1),"ok");
 const invite=await entryFor(context,p1.id);
 let touched=0,provider;
 const realFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=realFetch;});
 globalThis.fetch=async (url,options)=>{
   if(options.method==="GET")return Response.json(provider);
   touched++;
   const body=options.body;
   assert.match(options.headers["Idempotency-Key"],/^wpu-entry-/);
   assert.equal(body.get("line_items[0][price_data][unit_amount]"),"8000");
   assert.equal(body.get("payment_intent_data[receipt_email]"),"p2@example.com");
   provider={id:"cs_test_example",status:"open",mode:"payment",livemode:false,amount_total:8000,currency:"sgd",
     url:"https://checkout.stripe.com/c/pay/example",payment_status:"unpaid",client_reference_id:invite.id,
     metadata:{wpu_entry:body.get("metadata[wpu_entry]"),wpu_attempt:body.get("metadata[wpu_attempt]")}};
   return Response.json(provider);
 };
 assert.ok((await startCheckout(cfg,context,p1.id,"a1",invite.id)).error);
 assert.equal(touched,0);
 assert.equal(await acceptEntry(context,p2,invite.invite),"ok");
 assert.equal((await entryFor(context,p2.id)).status,"ready");
 const [winner,other]=await Promise.all([startCheckout(cfg,context,p2.id,"a2",invite.id),startCheckout(cfg,context,p1.id,"a1",invite.id)]);
 assert.equal(winner.url,provider.url);
 assert.ok(other.error);
 assert.equal(touched,1);
 assert.equal((await startCheckout(cfg,context,p2.id,"a2",invite.id)).url,provider.url);
 assert.equal(touched,1);
 assert.equal(await settleCheckout(cfg,{...provider,status:"complete",payment_status:"paid",amount_total:7999,payment_intent:"pi_abcd"}),false);
 assert.equal((await entryFor(context,p1.id)).status,"paying");
 provider={...provider,status:"complete",payment_status:"paid",payment_intent:"pi_abcd"};
 const raw=JSON.stringify({type:"checkout.session.completed",data:{object:provider}});
 const ts=current();
 const sig="t="+ts+",v1="+createHmac("sha256",cfg.signing).update(ts+"."+raw).digest("hex");
 assert.equal(verifiedWebhook(raw,sig,cfg.signing,ts),true);
 assert.equal(verifiedWebhook(raw+" ",sig,cfg.signing,ts),false);
 assert.equal(verifiedWebhook(raw,sig,cfg.signing,ts+301),false);
 await processWebhook(cfg,raw);
 await processWebhook(cfg,raw);
 assert.equal((await entryFor(context,p1.id)).status,"confirmed");
 assert.equal((await entryFor(context,p2.id)).status,"confirmed");
 assert.equal(await withdrawEntry(context,p2.id,invite.id),false);
 assert.equal(checkoutConfig(),null);
});

test("unused registration may be reset without allowing rule changes through unpublish",async t=>{
 fixture(t);
 const div=newDivision("singles",crypto.randomUUID(),[]);
 const {event,draft}=await create(div);
 assert.equal(await resetUnusedRegistration("a1",event.id,div.id),false);
 assert.equal(await setRegistrationPaused("a1",event.id,div.id,true),true);
 assert.equal((await changeEvent("a1",event.id,1,"unpublish")).status,"ok");
 assert.equal((await changeEvent("a1",event.id,1,"save",{...draft,venue:"New courts"})).status,"ok");
 assert.equal((await changeEvent("a1",event.id,2,"publish")).status,"invalid");
 assert.equal(await resetUnusedRegistration("a1",event.id,div.id),true);
 assert.equal((await changeEvent("a1",event.id,2,"publish")).status,"ok");
});

test("only verified expiry releases a checkout seat to the waitlist",async t=>{
 const db=fixture(t);
 const division=newDivision("singles",crypto.randomUUID(),[]);
 const {context}=await create(division,8000);
 const ps=await Promise.all([1,2,3].map(player));
 for(const p of ps) assert.equal(await startEntry(context,p),"ok");
 const first=await entryFor(context,ps[0].id);
 assert.equal((await entryFor(context,ps[2].id)).status,"waitlisted");
 const old=globalThis.fetch;
 t.after(()=>{globalThis.fetch=old;});
 let session;
 globalThis.fetch=async(_url,options)=>{
   session={id:"cs_test_expiration",client_reference_id:first.id,mode:"payment",livemode:false,status:"open",
    amount_total:8000,currency:"sgd",payment_status:"unpaid",url:"https://checkout.stripe.com/c/pay/demo",
    metadata:{wpu_entry:first.id,wpu_attempt:options.body.get("metadata[wpu_attempt]")}};
   return Response.json(session);
 };
 assert.ok((await startCheckout(cfg,context,ps[0].id,"a1",first.id)).url);
 db.prepare("UPDATE wpu_event_entries SET checkout_started=? WHERE id=?").run(current()-86400,first.id);
 assert.equal((await entryFor(context,ps[2].id)).status,"waitlisted");
 assert.equal(await settleCheckout(cfg,{...session,status:"expired",livemode:true}),false);
 assert.equal(await settleCheckout(cfg,{...session,status:"expired"}),true);
 assert.equal((await entryFor(context,ps[2].id)).status,"offered");
 assert.equal((await entryFor(context,ps[0].id)).status,"expired");
});
