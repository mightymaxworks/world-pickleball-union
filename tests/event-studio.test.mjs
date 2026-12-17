import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { emptyDraft, parseDraft, publishIssues, publicProgramme, displayDate, eventSlug } from "../src/lib/events/model.ts";
import { canReviewSanctions, decideSanction, organiserSanctions, sanctionQueue, sanctionReviewReady, submitSanctions } from "../src/lib/events/sanction-service.ts";
import { evenStartingScores, startingScoreFor } from "../src/lib/events/starting-score.ts";
import { readEvidence } from "../src/lib/events/sanction.ts";
import { changeDoublesCategory, changeSinglesCategory, describeEntry, newDivision, nextDivisionName, planDivisions, MAX_DIVISIONS } from "../src/lib/events/competition.ts";
import { changeEvent, createEvent, eventStudioReady, getEvent, getPublicEvent, listEvents, listOrganisations, setEventArchived } from "../src/lib/events/service.ts";

import { importExternalRoster } from "../src/lib/entries/external-roster.ts";

import { resetUnusedRegistration,setRegistrationPaused } from "../src/lib/entries/service.ts";

const schema=filename=>readFileSync(new URL("../database/"+filename,import.meta.url),"utf8");
const activity=(time,title="Beginner clinic")=>({id:crypto.randomUUID(),kind:"clinic",title,time,location:"Court 1",description:"A coached warm-up."});
const rally=(time="08:30")=>({title:"Rally Day",date:"2027-04-17",timezone:"Asia/Singapore",venue:"Eastside Courts",description:"A community event.",activities:[activity(time),activity("","Internal planning") ]});
const binding=Symbol.for("__cloudflare-context__");
function fixture() {
 const db=new DatabaseSync(":memory:");
 db.exec(schema("wpu-identity-foundation-v1.sql"));
 db.exec(schema("wpu-passwordless-auth-v1.sql"));
 globalThis[binding]={env:{WPU_DB:{prepare:query=>({bind:(...parameters)=>({all:async()=>({results:db.prepare(query).all(...parameters)})})})}}};
 db.exec(`
 INSERT INTO wpu_organisations(id,name,status) VALUES('a','Federation A','verified'),('b','Federation B','verified'),('c','Federation C','pending');
 INSERT INTO wpu_persons(id,display_name) VALUES('p1','One'),('p2','Two'),('p3','Three'),('p4','Four');
 INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES('one','p1','one'),('two','p2','two'),('three','p3','three'),('four','p4','four');
 INSERT INTO wpu_auth_emails(email_normalized,account_id,verified_at) VALUES('one@example.com','one','2027-01-01'),('two@example.com','two','2027-01-01'),('three@example.com','three','2027-01-01'),('four@example.com','four',NULL);
 INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('org-a','one','organiser','organisation','a'),('org-b','two','organiser','organisation','b'),
  ('ordinary','three','organisation_admin','organisation','a'),('unverified','four','organiser','organisation','a'),('unapproved','one','organiser','organisation','c');
 `);
 return db;
}

test("the draft parser rejects malformed dates, zones, times and unsupported activities",()=>{
 assert.equal(parseDraft({...rally(),date:"2027-02-30"}),null);
 assert.equal(parseDraft({...rally(),timezone:"Mars/Crater"}),null);
 assert.equal(parseDraft({...rally(),activities:[activity("09:99")]}),null);
 assert.equal(parseDraft({...rally(),activities:[{...activity("08:00"),kind:"constructor"}]}),null);
 const duplicate=activity("08:00");
 assert.equal(parseDraft({...rally(),activities:[duplicate,duplicate]}),null);
 assert.equal(publishIssues(emptyDraft()).length,4);
 assert.match(eventSlug("测试",crypto.randomUUID()),/^event-/);
});

test("bulk planning makes distinct category and age rows without reclassifying legacy singles",()=>{
 const existing=newDivision("singles",crypto.randomUUID(),[]);
 const plan=planDivisions(["mens-singles","womens-singles","mixed","team"],[null,35,50],[existing]);
 assert.equal(plan.length,10);
 const women=plan.find(d=>d.kind==="womens-singles"&&d.minimumAge===35);
 assert.equal(women.name,"Women’s Singles 35+");
 assert.equal(plan.filter(d=>d.kind==="team").length,1);
 const real=plan.map(d=>({...d,id:crypto.randomUUID()}));
 const parsed=parseDraft({...rally(),divisions:[existing,...real]});
 assert.equal(parsed.divisions[0].kind,"singles");
 const division=publicProgramme(parsed).divisions.find(d=>d.name===women.name);
 assert.equal(division.minimumAge,35);
 assert.match(describeEntry(division,displayDate),/35 or older on the event date/);
 const changed=changeSinglesCategory(division,"mens-singles",[]);
 assert.equal(changed.name,"Men’s Singles 35+");
 const ranked={...division,entry:{mode:"ranking",track:"womens-singles",minimum:10,cutoffDate:"2027-04-16"}};
 assert.match(describeEntry(ranked,displayDate),/Each player needs 10 WPU Women’s Singles points/);
 assert.equal(parseDraft({...rally(),divisions:[{...ranked,entry:{...ranked.entry,track:"mens-singles"}}]}),null);
 assert.equal(parseDraft({...rally(),divisions:[{...division,minimumAge:-1}]}),null);
});

test("verified scoped organiser drafts stay private, publish atomically and remain isolated", async t=>{
 const db=fixture();t.after(()=>{db.close();delete globalThis[binding];});
 assert.equal(await eventStudioReady(),false);
 db.exec(schema("wpu-event-studio-v1.sql"));
 assert.equal(await eventStudioReady(),true);
 assert.deepEqual(await listOrganisations("one"),[{id:"a",name:"Federation A"}]);
 assert.deepEqual(await listOrganisations("three"),[]);
 assert.deepEqual(await listOrganisations("four"),[]);
 assert.equal(await createEvent("one","b",rally()),null);
 assert.equal(await createEvent("one","c",rally()),null);
 const event=await createEvent("one","a",rally());
 assert.equal(event.revision,1);
 assert.equal(await getPublicEvent(event.slug),null);
 assert.equal(await getEvent("two",event.id),null);
 assert.deepEqual(await listEvents("two"),[]);
 assert.equal((await changeEvent("two",event.id,1,"publish")).status,"missing");
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"ok");
 const first=await getPublicEvent(event.slug);
 assert.equal(first.organiser,"Federation A");
 assert.equal(first.programme.activities[0].time,"08:30");
 assert.equal(first.programme.activities.length,1);
 assert.ok(!JSON.stringify(first).includes("Internal planning"));
 assert.equal((await changeEvent("one",event.id,1,"save",rally("08:00"))).status,"ok");
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"stale");
 assert.equal((await getPublicEvent(event.slug)).programme.activities[0].time,"08:30");
 assert.equal((await changeEvent("one",event.id,2,"publish")).status,"ok");
 assert.equal((await getPublicEvent(event.slug)).programme.activities[0].time,"08:00");
 assert.equal((await changeEvent("one",event.id,2,"unpublish")).status,"ok");
 assert.equal(await getPublicEvent(event.slug),null);
 assert.equal((await getEvent("one",event.id)).draft.activities[0].time,"08:00");
 assert.deepEqual(db.prepare("SELECT action FROM wpu_studio_event_audit ORDER BY sequence").all().map(x=>x.action),
  ["created","published","draft_saved","published","unpublished"]);
 db.exec("UPDATE wpu_role_assignments SET revoked_at='2027-01-01' WHERE id='org-a'");
 assert.equal(await getEvent("one",event.id),null);
 assert.equal((await changeEvent("one",event.id,2,"save",rally())).status,"missing");
 assert.deepEqual(await listEvents("one"),[]);
});

test("each preset sets an open entry, an editable format and capacity in the right units",()=>{
 const d1=newDivision("singles",crypto.randomUUID(),[]);
 const d2=newDivision("doubles",crypto.randomUUID(),[]);
 const d3=newDivision("mixed",crypto.randomUUID(),[]);
 const d4=newDivision("team",crypto.randomUUID(),[]);
 assert.deepEqual([d1,d2,d3,d4].map(d=>d.entry.mode),["open","open","open","open"]);
 assert.deepEqual([d1,d2,d3,d4].map(d=>d.capacity),[16,16,16,8]);
 assert.equal(d1.format,"pools");
 assert.equal(d4.format,"round-robin");
 assert.equal(nextDivisionName("Open singles",[d1]),"Open singles 2");
 assert.equal(describeEntry(d1,displayDate),"No WPU ranking required.");
 assert.equal(parseDraft(rally()).divisions.length,0);
 assert.equal(publishIssues(parseDraft({...rally(),activities:[],divisions:[d1,d2,d3,d4]})).length,0);
});

test("round robin plus knockout is a valid draft and public division format",()=>{
 const hybrid={...newDivision("mixed",crypto.randomUUID(),[]),format:"pools"};
 const draft=parseDraft({...rally(),divisions:[hybrid]});
 assert.deepEqual(draft.divisions,[hybrid]);
 assert.equal(publishIssues(draft).length,0);
 assert.equal(publicProgramme(draft).divisions[0].format,"pools");
});

test("division rules reject skill-rating fields and incompatible ranking tracks",()=>{
 const division=newDivision("mixed",crypto.randomUUID(),[]);
 const ranked={...division,entry:{mode:"ranking",track:"mixed-doubles",minimum:800,cutoffDate:"2027-04-10"}};
 const data={...rally(),activities:[],divisions:[ranked]};
 assert.match(describeEntry(ranked,displayDate),/^Both partners independently need 800 WPU Mixed Doubles points/);
 assert.doesNotMatch(describeEntry(ranked,displayDate),/DUPR/);
 assert.equal(parseDraft({...data,divisions:[{...ranked,skillRating:4}]}),null);
 assert.equal(parseDraft({...data,divisions:[{...ranked,entry:{...ranked.entry,duprMaximum:3}}]}),null);
 assert.equal(parseDraft({...data,divisions:[{...ranked,entry:{...ranked.entry,track:"mens-doubles"}}]}),null);
 assert.equal(parseDraft({...data,divisions:[{...ranked,entry:{...ranked.entry,cutoffDate:"2027-02-30"}}]}),null);
 assert.equal(parseDraft({...data,divisions:[ranked,ranked]}),null);
 assert.equal(parseDraft({...data,divisions:Array.from({length:MAX_DIVISIONS+1},()=>({...ranked,id:crypto.randomUUID()}))}),null);
 const team={...newDivision("team",crypto.randomUUID(),[]),entry:{mode:"ranking",track:"team",minimum:10,cutoffDate:"2027-04-10"}};
 assert.match(describeEntry(team,displayDate),/^Each team needs 10 WPU team ranking points/);
 assert.match(publishIssues(parseDraft({...data,divisions:[{...ranked,entry:{...ranked.entry,minimum:null}}]})).join(" "),/minimum number/);
 assert.match(publishIssues(parseDraft({...data,divisions:[{...ranked,entry:{...ranked.entry,cutoffDate:"2027-04-20"}}]})).join(" "),/on or before/);
 assert.match(publishIssues(parseDraft({...data,divisions:[{...ranked,capacity:1}]})).join(" "),/capacity/);
 assert.match(publishIssues(parseDraft({...data,divisions:[ranked,{...ranked,id:crypto.randomUUID()}]})).join(" "),/distinct name/);
 assert.deepEqual(Object.keys(publicProgramme(parseDraft(data)).divisions[0]),["id","kind","name","format","capacity","entry"]);
});

test("a competition can publish without a programme, but never leaks edits or auto-opens entries",async t=>{
 const db=fixture();t.after(()=>{db.close();delete globalThis[binding];});
 db.exec(schema("wpu-event-studio-v1.sql"));
 const division=newDivision("singles",crypto.randomUUID(),[]);
 const plan={...rally(),activities:[activity("","Private scratchpad")],divisions:[division]};
 const event=await createEvent("one","a",plan);
 assert.equal(await getPublicEvent(event.slug),null);
 assert.equal((await changeEvent("two",event.id,1,"publish")).status,"missing");
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"ok");
 const first=await getPublicEvent(event.slug);
 assert.equal(first.programme.activities.length,0);
 assert.equal(first.programme.divisions[0].name,"Open singles");
 assert.ok(!JSON.stringify(first).includes("Private scratchpad"));
 assert.ok(!JSON.stringify(first).includes("sanction"));
 const incomplete={...division,entry:{mode:"ranking",track:null,minimum:null,cutoffDate:""}};
 assert.equal((await changeEvent("one",event.id,1,"save",{...plan,divisions:[incomplete]})).status,"ok");
 assert.equal((await changeEvent("one",event.id,2,"publish")).status,"invalid");
 assert.deepEqual(await getPublicEvent(event.slug),first);
 assert.equal((await changeEvent("one",event.id,2,"unpublish")).status,"ok");
 assert.equal(await getPublicEvent(event.slug),null);
});

const evidence={field:"Expected competitive field",officiating:"Named head referee and court officials",verification:"Director reviews signed score sheets"};
const central={account:"three",email:"three@example.com"};
const scoped={account:"two",email:"two@example.com"};
function sanctionFixture(t) {
 const db=fixture();t.after(()=>{db.close();delete globalThis[binding];});
 db.exec(schema("wpu-event-studio-v1.sql"));
 db.exec(schema("wpu-organisation-intake-v1.sql"));
 db.exec(schema("wpu-control-affiliations-v1.sql"));
 db.exec(schema("wpu-federation-activation-v1.sql"));
 db.exec(schema("wpu-event-sanction-v1.sql"));
 db.exec(`INSERT INTO wpu_organisation_intake_reviewers(account_id) VALUES('three'),('two');
  INSERT INTO wpu_federation_publishers(account_id) VALUES('three');`);
 return db;
}
function competitionPlan() {
 const singles=newDivision("singles",crypto.randomUUID(),[]);
 const mixed=newDivision("mixed",crypto.randomUUID(),[]);
 const ranked={...mixed,name:"International Mixed",entry:{mode:"ranking",track:"mixed-doubles",minimum:800,cutoffDate:"2027-04-03"}};
 return { ...rally(),venue:'Élite "Court" 🏓',activities:[],divisions:[singles,ranked] };
}

test("changing an age bracket invalidates the previous sanction review basis",async t=>{
 sanctionFixture(t);
 const draft=competitionPlan();
 const division={...newDivision("womens-singles",crypto.randomUUID(),[]),minimumAge:35};
 const event=await createEvent("one","a",{...draft,divisions:[division]});
 assert.equal(await submitSanctions("one",event,[division.id],"T3",evidence),"ok");
 const first=(await sanctionQueue(central,false,0)).items[0];
 assert.equal(first.minimumAge,35);
 assert.equal(first.current,true);
 const edit=await changeEvent("one",event.id,1,"save",{...event.draft,divisions:[{...division,minimumAge:50}]});
 assert.equal(edit.status,"ok");
 assert.equal((await sanctionQueue(central,false,0)).items.find(x=>x.id===first.id).current,false);
 assert.equal(await decideSanction(central,first.id,"approved",""),false);
 assert.equal(await submitSanctions("one",edit.event,[division.id],"T3",evidence),"ok");
 const second=(await sanctionQueue(central,false,0)).items.find(x=>x.id!==first.id);
 assert.equal(second.minimumAge,50);
 assert.equal(await decideSanction(central,second.id,"approved",""),true);
});

test("a complete Local Open division gets T5 only on publication, including without a review migration",async t=>{
 const db=fixture();t.after(()=>{db.close();delete globalThis[binding];});
 db.exec(schema("wpu-event-studio-v1.sql"));
 const plan=competitionPlan(), [open,ranked]=plan.divisions;
 const event=await createEvent("one","a",plan);
 assert.equal(await sanctionReviewReady(),false);
 assert.equal(await getPublicEvent(event.slug),null);
 assert.deepEqual((await organiserSanctions("one",event)).preview,{[open.id]:"T5"});
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"ok");
 assert.deepEqual((await getPublicEvent(event.slug)).tiers,{[open.id]:"T5"});
 const stored=JSON.parse(db.prepare("SELECT published_json FROM wpu_studio_events").get().published_json);
 assert.equal(stored.sanctionPolicy,1);
 assert.equal(stored.programme.divisions[1].id,ranked.id);
 // A pre-release publication remains a public programme without editorial backfilling.
 delete stored.sanctionPolicy;
 db.prepare("UPDATE wpu_studio_events SET published_json=? WHERE id=?").run(JSON.stringify(stored),event.id);
 assert.deepEqual((await getPublicEvent(event.slug)).tiers,{});
});

test("higher tier requests and review are scoped, atomic, and limited to the reviewed division",async t=>{
 const db=sanctionFixture(t);
 const plan=competitionPlan(), [open,ranked]=plan.divisions;
 const event=await createEvent("one","a",plan);
 assert.equal(await canReviewSanctions(scoped),false);
 assert.equal(await canReviewSanctions({...central,email:scoped.email}),false);
 assert.equal(await canReviewSanctions(central),true);
 assert.equal(readEvidence({...evidence,field:" "}),null);
 assert.equal(await submitSanctions("two",event,[open.id,ranked.id],"T2",evidence),"conflict");
 assert.equal(await submitSanctions("one",event,[open.id,ranked.id],"T2",evidence),"ok");
 assert.equal(await submitSanctions("one",event,[open.id,ranked.id],"T2",evidence),"conflict");
 assert.equal((await organiserSanctions("two",event)).requests.length,0);
 assert.equal((await sanctionQueue(scoped,false,0)).items.length,0);
 const queue=(await sanctionQueue(central,false,0)).items;
 assert.equal(queue.length,2);
 assert.ok(queue.every(x=>x.current));
 const openRequest=queue.find(x=>x.division===open.name);
 const rankedRequest=queue.find(x=>x.division===ranked.name);
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"ok");
 assert.deepEqual((await getPublicEvent(event.slug)).tiers,{[open.id]:"T5"});
 assert.equal(await decideSanction(scoped,rankedRequest.id,"approved",""),false);
 assert.equal(await decideSanction(central,rankedRequest.id,"approved",""),true);
 assert.equal(await decideSanction(central,rankedRequest.id,"approved",""),false);
 assert.equal(await decideSanction(central,openRequest.id,"changes_requested",""),false);
 assert.equal(await decideSanction(central,openRequest.id,"changes_requested","Confirm officials"),true);
 assert.equal((await sanctionQueue(central,false,0)).items.length,0);
 assert.equal((await sanctionQueue(central,true,0)).items.length,2);
 const published=await getPublicEvent(event.slug);
 assert.deepEqual(published.tiers,{[open.id]:"T5",[ranked.id]:"T2"});
 assert.doesNotMatch(JSON.stringify(published),/Confirm officials|Named head referee|decided/);
 assert.equal((await organiserSanctions("one",event)).requests.find(x=>x.id===openRequest.id).note,"Confirm officials");
 assert.throws(()=>db.prepare("UPDATE wpu_event_sanction_requests SET requested_tier='T1' WHERE id=?").run(rankedRequest.id),/decide only once/);
 assert.throws(()=>db.prepare("DELETE FROM wpu_event_sanction_requests WHERE id=?").run(rankedRequest.id),/retain competition/);
});

test("edits don’t alter live tiers, and a higher tier never carries to different division settings",async t=>{
 sanctionFixture(t);
 const plan=competitionPlan(), [open,ranked]=plan.divisions;
 const event=await createEvent("one","a",plan);
 assert.equal(await submitSanctions("one",event,[open.id,ranked.id],"T3",evidence),"ok");
 const queue=(await sanctionQueue(central,false,0)).items;
 const pending=queue.find(x=>x.division===open.name);
 const approved=queue.find(x=>x.division===ranked.name);
 // Unrelated programme and description changes do not require a new decision.
 const description={...plan,description:"Revised promoter copy",activities:[activity("09:00")]};
 const saved=await changeEvent("one",event.id,1,"save",description);
 assert.equal(saved.status,"ok");
 assert.equal(await submitSanctions("one",event,[open.id],"T4",evidence),"conflict");
 assert.equal(await decideSanction(central,approved.id,"approved",""),true);
 assert.equal((await changeEvent("one",event.id,2,"publish")).status,"ok");
 assert.equal((await getPublicEvent(event.slug)).tiers[ranked.id],"T3");
 const changed={...description,venue:"Different venue",divisions:[{...open,capacity:32},ranked]};
 const current=await changeEvent("one",event.id,2,"save",changed);
 assert.equal(current.status,"ok");
 assert.equal((await getPublicEvent(event.slug)).tiers[ranked.id],"T3");
 assert.equal((await sanctionQueue(central,false,0)).items[0].current,false);
 assert.equal(await decideSanction(central,pending.id,"approved",""),false);
 assert.equal(await decideSanction(central,pending.id,"changes_requested","Resubmit the new plan"),true);
 assert.equal((await changeEvent("one",event.id,3,"publish")).status,"ok");
 assert.deepEqual((await getPublicEvent(event.slug)).tiers,{[open.id]:"T5"});
 assert.equal(await submitSanctions("one",current.event,[ranked.id],"T3",evidence),"ok");
});

test("men’s, women’s and mixed doubles use distinct tracks while older doubles still load",()=>{
 const cutoff={mode:"ranking",minimum:800,cutoffDate:"2027-04-10"};
 const plan={...rally(),activities:[]};
 const men=newDivision("mens-doubles",crypto.randomUUID(),[]);
 const women=newDivision("womens-doubles",crypto.randomUUID(),[]);
 const mixed=newDivision("mixed",crypto.randomUUID(),[]);
 const legacy=newDivision("doubles",crypto.randomUUID(),[]);
 assert.equal(men.name,"Men’s Doubles");
 assert.equal(women.name,"Women’s Doubles");
 assert.equal(mixed.entry.mode,"open");
 for(const [division,track] of [[men,"mens-doubles"],[women,"womens-doubles"],[mixed,"mixed-doubles"]]){
  const ranked={...division,entry:{...cutoff,track}};
  assert.equal(parseDraft({...plan,divisions:[ranked]}).divisions[0].kind,division.kind);
  assert.match(describeEntry(ranked,displayDate),/^Both partners independently need 800 WPU/);
  for(const other of ["mens-doubles","womens-doubles","mixed-doubles"].filter(t=>t!==track)){
   assert.equal(parseDraft({...plan,divisions:[{...ranked,entry:{...cutoff,track:other}}]}),null);
  }
 }
 const legacyRanked={...legacy,entry:{...cutoff,track:"mens-doubles"}};
 assert.deepEqual(parseDraft({...plan,divisions:[legacyRanked]}).divisions[0],legacyRanked);
 const womenEdited=changeDoublesCategory(legacyRanked,"womens-doubles",[legacyRanked]);
 assert.equal(womenEdited.id,legacy.id);
 assert.equal(womenEdited.name,"Women’s Doubles");
 assert.deepEqual(womenEdited.entry,{...cutoff,track:"womens-doubles",minimum:null});
 const sameTrack=changeDoublesCategory({...legacyRanked,name:"National Pairs"},"mens-doubles",[]);
 assert.equal(sameTrack.name,"National Pairs");
 assert.deepEqual(sameTrack.entry,legacyRanked.entry);
});

test("changing the doubles category is explicit and does not rewrite an existing public division or its approval",async t=>{
 sanctionFixture(t);
 const legacy=newDivision("doubles",crypto.randomUUID(),[]);
 const plan={...rally(),activities:[],divisions:[legacy]};
 const event=await createEvent("one","a",plan);
 assert.equal(await submitSanctions("one",event,[legacy.id],"T3",evidence),"ok");
 const request=(await sanctionQueue(central,false,0)).items[0];
 assert.equal(await decideSanction(central,request.id,"approved",""),true);
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"ok");
 const women=changeDoublesCategory(legacy,"womens-doubles",[legacy]);
 assert.equal((await changeEvent("one",event.id,1,"save",{...plan,divisions:[women]})).status,"ok");
 let live=await getPublicEvent(event.slug);
 assert.equal(live.programme.divisions[0].kind,"doubles");
 assert.equal(live.tiers[legacy.id],"T3");
 assert.equal((await changeEvent("one",event.id,2,"publish")).status,"ok");
 live=await getPublicEvent(event.slug);
 assert.equal(live.programme.divisions[0].kind,"womens-doubles");
 assert.equal(live.tiers[women.id],"T5");
});

function handicapPlan() {
 const plan=evenStartingScores();
 plan.matchups.womenMen={ahead:"women",points:3};
 plan.matchups.menMixed={ahead:"mixed",points:1};
 return plan;
}

test("Open Doubles starting scores resolve independently and follow the pair when sides reverse",()=>{
 assert.deepEqual(startingScoreFor(undefined,"women","men"),[0,0]);
 const plan=handicapPlan();
 assert.deepEqual(startingScoreFor(plan,"women","men"),[3,0]);
 assert.deepEqual(startingScoreFor(plan,"men","women"),[0,3]);
 assert.deepEqual(startingScoreFor(plan,"women","mixed"),[0,0]);
 assert.deepEqual(startingScoreFor(plan,"mixed","women"),[0,0]);
 assert.deepEqual(startingScoreFor(plan,"men","mixed"),[0,1]);
 assert.deepEqual(startingScoreFor(plan,"mixed","men"),[1,0]);
 for(const kind of ["women","men","mixed"]) assert.deepEqual(startingScoreFor(plan,kind,kind),[0,0]);
 // The organiser can choose either side, with no assumed advantage by pair type.
 plan.matchups.womenMixed={ahead:"mixed",points:4};
 assert.deepEqual(startingScoreFor(plan,"women","mixed"),[0,4]);
 plan.matchups.womenMixed={ahead:"women",points:11};
 assert.equal(startingScoreFor(plan,"women","mixed"),null);
});

test("only Open Doubles accepts starting-score settings, with no missing or over-target head starts at publish",()=>{
 const open=newDivision("doubles",crypto.randomUUID(),[]);
 const plan={...rally(),activities:[],divisions:[open]};
 assert.deepEqual(parseDraft(plan).divisions[0],open);
 const configured={...open,startingScore:handicapPlan()};
 const parsed=parseDraft({...plan,divisions:[configured]});
 assert.deepEqual(parsed.divisions[0],configured);
 assert.deepEqual(publishIssues(parsed),[]);
 assert.deepEqual(publicProgramme(parsed).divisions[0].startingScore,configured.startingScore);
 const asDivision=startingScore=>({...plan,divisions:[{...open,startingScore}]});
 for(const kind of ["singles","mens-doubles","womens-doubles","mixed","team"]){
  assert.equal(parseDraft({...plan,divisions:[{...configured,kind}]}),null);
 }
 const wrongSide=handicapPlan();
 wrongSide.matchups.womenMen.ahead="mixed";
 assert.equal(parseDraft(asDivision(wrongSide)),null);
 const decimal=handicapPlan();
 decimal.matchups.womenMen.points=0.5;
 assert.equal(parseDraft(asDivision(decimal)),null);
 const missingMatch=handicapPlan();
 delete missingMatch.matchups.womenMixed;
 assert.equal(parseDraft(asDivision(missingMatch)),null);
 const incomplete=handicapPlan();
 incomplete.matchups.womenMen.points=null;
 assert.match(publishIssues(parseDraft(asDivision(incomplete))).join(" "),/enter the starting points/);
 incomplete.matchups.womenMen.points=11;
 assert.match(publishIssues(parseDraft(asDivision(incomplete))).join(" "),/below the game target/);
 incomplete.gameTo=1;
 assert.match(publishIssues(parseDraft(asDivision(incomplete))).join(" "),/game target of at least 2/);
 const recategorised=changeDoublesCategory(configured,"mixed",[configured]);
 assert.equal(recategorised.startingScore,undefined);
 assert.ok(parseDraft({...plan,divisions:[recategorised]}));
});

test("a handicapped Open Doubles snapshot is participation-only while ordinary Open draws can still be sanctioned",async t=>{
 sanctionFixture(t);
 const open=newDivision("doubles",crypto.randomUUID(),[]);
 const regular=newDivision("doubles",crypto.randomUUID(),[open]);
 const third=newDivision("doubles",crypto.randomUUID(),[open,regular]);
 const initial={...rally(),activities:[],divisions:[open,regular,third]};
 const event=await createEvent("one","a",initial);
 assert.equal(await submitSanctions("one",event,[open.id,third.id],"T3",evidence),"ok");
 const queue=(await sanctionQueue(central,false,0)).items;
 const approved=queue.find(r=>r.division===open.name);
 const pending=queue.find(r=>r.division===third.name);
 assert.equal(await decideSanction(central,approved.id,"approved",""),true);
 assert.equal((await changeEvent("one",event.id,1,"publish")).status,"ok");
 assert.equal((await getPublicEvent(event.slug)).tiers[open.id],"T3");
 const revised={...initial,divisions:[{...open,startingScore:handicapPlan()},
   {...regular,startingScore:evenStartingScores()},{...third,startingScore:handicapPlan()}]};
 const saved=await changeEvent("one",event.id,1,"save",revised);
 assert.equal(saved.status,"ok");
 assert.equal((await getPublicEvent(event.slug)).tiers[open.id],"T3");
 assert.equal(await submitSanctions("one",saved.event,[open.id,regular.id],"T2",evidence),"participation");
 assert.equal((await sanctionQueue(central,false,0)).items.find(r=>r.id===pending.id).current,false);
 assert.equal(await decideSanction(central,pending.id,"approved",""),false);
 assert.equal((await changeEvent("one",event.id,2,"publish")).status,"ok");
 const page=await getPublicEvent(event.slug);
 assert.deepEqual(page.tiers,{[regular.id]:"T5"});
 assert.deepEqual(page.programme.divisions[0].startingScore,handicapPlan());
});

test("an unused paused division can switch and imported test events can go offline and restore",async t=>{
 const db=fixture();t.after(()=>{db.close();delete globalThis[binding];});
 for(const file of ["studio","entries","registration-setup","external-rosters","archive","organiser-roster"])db.exec(schema("wpu-event-"+file+"-v1.sql"));
 db.exec(schema("wpu-tournament-run-v1.sql"));
 const division={...newDivision("doubles",crypto.randomUUID(),[]),format:"round-robin"};
 const event=await createEvent("one","a",{...rally(),divisions:[division]});
 globalThis[binding].env.WPU_EXTERNAL_ROSTER_EVENT_ID=event.id;
 const {event:published}=await changeEvent("one",event.id,1,"publish");
 function register(){
  db.prepare(`INSERT INTO wpu_event_registration VALUES(?,?,?,?,?, ?,0,'SGD','','',?,?,'Eastside Courts','Asia/Singapore',0)`)
    .run(event.id,division.id,division.name,"doubles",division.capacity,Math.floor(Date.now()/1000)+3600,JSON.stringify(division),event.draft.date);
 }
 register();
 db.prepare(`INSERT INTO wpu_event_entries(id,event_id,division_id,lead_id,status,reserved,created_at)
   VALUES('held',?,?,'p2','invited',1,0)`).run(event.id,division.id);
 assert.equal(await resetUnusedRegistration("one",event.id,division.id),false);
 assert.equal(await setEventArchived("one",event.id,1,true),"entries");
 assert.equal(db.prepare("SELECT paused FROM wpu_event_registration").get().paused,0);
 db.exec("DELETE FROM wpu_event_entries WHERE id='held'");
 assert.equal(await setRegistrationPaused("one",event.id,division.id,true),true);
 assert.equal(await resetUnusedRegistration("two",event.id,division.id),false);
 assert.equal(await resetUnusedRegistration("one",event.id,division.id),true);
 const csv="player_id,player_name,team_id\na,Ada,one\nb,Bea,one\nc,Chen,two\nd,Dee,two\ne,Elle,three\nf,Fox,three\ng,Gray,four\nh,Hana,four";
 const preview=await importExternalRoster("one",published,division.id,csv,undefined,true);
 assert.ok(preview.ok,JSON.stringify(preview));
 assert.equal((await importExternalRoster("one",published,division.id,csv,preview.receipt,false)).imported,4);
 assert.equal((await changeEvent("one",event.id,1,"unpublish")).status,"invalid");
 assert.equal(await setEventArchived("two",event.id,1,true),"conflict");
 assert.equal(await setEventArchived("one",event.id,1,true),"ok");
 assert.equal(await getPublicEvent(event.slug),null);
 assert.equal(await getEvent("one",event.id),null);
 const [archived]=await listEvents("one");
 assert.equal(archived.archived,true);
 assert.equal(db.prepare("SELECT count(*) AS n FROM wpu_event_external_rosters").get().n,1);
 assert.equal(await setEventArchived("one",event.id,1,false),"conflict");
 assert.equal(await setEventArchived("one",event.id,archived.revision,false),"ok");
 assert.equal((await getEvent("one",event.id)).publishedRevision,null);
 assert.equal(await getPublicEvent(event.slug),null);
 assert.equal((await changeEvent("one",event.id,archived.revision,"publish")).status,"ok");
});

test("reusable venues are tenant scoped, deduplicated and initialise only unsaved event courts",async t=>{
 const {parseVenueInput}=await import("../src/lib/venues/model.ts");
 const {venuesReady,createVenue,listVenues,getVenue,mayUseVenues}=await import("../src/lib/venues/service.ts");
 const {loadSchedule,saveSchedule}=await import("../src/lib/scheduling/service.ts");
 const db=fixture();t.after(()=>{db.close();delete globalThis[binding];});
 db.exec(schema("wpu-event-studio-v1.sql"));db.exec(schema("wpu-event-schedule-v1.sql"));
 const legacy=await createEvent("one","a",rally());assert.ok(legacy);
 assert.equal(await venuesReady(),false);
 const legacyPlan=await loadSchedule("one",legacy.id);assert.equal(legacyPlan.book.plans[0].courts.length,2);
 db.exec(schema("wpu-venues-v1.sql"));
 assert.equal(await venuesReady(),true);
 const input=parseVenueInput({name:"Fictional Harbour Hall",localName:"测试球馆",country:"Singapore",city:"Singapore",timezone:"Asia/Singapore",address:"",courtNames:["Centre court","Court 2","Court 3"]});
 assert.ok(input);
 assert.equal(parseVenueInput({...input,courtNames:["Court 1","court 1"]}),null);
 assert.equal(parseVenueInput({...input,timezone:"Mars/Crater"}),null);
 assert.equal(await mayUseVenues("one","a"),true);assert.equal(await mayUseVenues("one","b"),false);
 assert.equal(await createVenue("one","b",input),null);
 assert.equal(await createVenue("four","a",input),null);
 const created=await createVenue("one","a",input);
 assert.ok(created&&!created.reused);const venue=created.venue;
 const same=await createVenue("one","a",{...input,name:"  fictional harbour hall "});
 assert.equal(same.reused,true);assert.equal(same.venue.id,venue.id);
 const other=await createVenue("two","b",input);assert.notEqual(other.venue.id,venue.id);
 assert.deepEqual(await listVenues("one","b",""),[]);
 assert.equal(await getVenue("two","b",venue.id),null);
 assert.equal((await listVenues("one","a","测试")).length,1);
 assert.equal((await listVenues("one","a","HARBOUR singapore")).length,1);
 assert.deepEqual(await listVenues("one","a","no match"),[]);
 const selected={...rally(),venue:venue.name,venueId:venue.id,venueCourtIds:[venue.courts[2].id,venue.courts[0].id]};
 assert.equal(parseDraft({...selected,venueCourtIds:[venue.courts[0].id,venue.courts[0].id]}),null);
 assert.equal(await createEvent("two","b",selected),null);
 assert.equal(await createEvent("one","a",{...selected,venue:"Other name"}),null);
 const event=await createEvent("one","a",selected);assert.ok(event);
 assert.equal(event.draft.venueId,venue.id);
 assert.deepEqual(event.draft.venueCourtIds,selected.venueCourtIds);
 const initial=await loadSchedule("one",event.id);
 assert.deepEqual(initial.book.plans[0].courts,[venue.courts[0],venue.courts[2]]);
 assert.ok(initial.book.plans[0].windows.every(w=>[venue.courts[0].id,venue.courts[2].id].includes(w.court)));
 assert.deepEqual(await loadSchedule("one",legacy.id),legacyPlan);
 assert.equal((await saveSchedule("one",event.id,0,initial.book,event.revision)).status,"ok");
 const replaced={...selected,venue:"One-off venue",venueId:undefined,venueCourtIds:undefined};
 assert.equal((await changeEvent("one",event.id,1,"save",replaced)).status,"ok");
 assert.deepEqual((await loadSchedule("one",event.id)).book.plans[0].courts,initial.book.plans[0].courts);
 assert.equal((await changeEvent("one",event.id,2,"save",{...selected,venueId:other.venue.id})).status,"invalid");
 assert.equal((await changeEvent("one",event.id,2,"save",selected)).status,"ok");
 assert.equal((await changeEvent("one",event.id,3,"publish")).status,"ok");
 const published=await getPublicEvent(event.slug);
 assert.equal(published.programme.venue,venue.name);
 assert.equal(published.programme.venueId,undefined);
 assert.equal(published.programme.venueCourtIds,undefined);
 assert.equal(db.prepare("SELECT count(*) n FROM wpu_venues").get().n,2);
 assert.equal(db.prepare("SELECT count(*) n FROM wpu_studio_events").get().n,2);
});
