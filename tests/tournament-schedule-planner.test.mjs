import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { bookingIssue, defaultPlan, defaultRule, drawForPlan, generatePlan, initialSchedulePublication, parseScheduleBook, placementIssue } from "../src/lib/scheduling/planner.ts";
import { loadSchedule, saveSchedule, scheduleReady } from "../src/lib/scheduling/service.ts";
import { createEvent, changeEvent, getPublicEvent } from "../src/lib/events/service.ts";
import { newDivision } from "../src/lib/events/competition.ts";

const saturday="2026-12-05", sunday="2026-12-06";
const division=(id,name,kind="mens-doubles",format="round-robin",capacity=4)=>({...newDivision(kind,id,[]),name,format,capacity});
const weekend=()=>{const p=defaultPlan(saturday);p.days.push(sunday);p.windows.push(...p.courts.map(c=>({date:sunday,court:c.id,start:540,end:1020})));return p;};
const matchFor=(draw,id)=>draw.matches.find(m=>m.id===id);

test("generate several divisions around required senior days, a court closure and a fixed final",()=>{
 const plan=weekend();
 const divisions=[division("open","Open Singles","singles"),division("seniors50","Seniors 50+"),division("seniors60","Seniors 60+"),division("teams","Team relay","team")];
 plan.rules=divisions.slice(0,3).map(d=>({...defaultRule(d),days:d.id==="open"?[]:[saturday],preferred:d.id==="open"?sunday:""}));
 plan.windows=plan.windows.filter(w=>w.date!==sunday||w.court!=="court-2");
 plan.bookings=[{id:"final",name:"Open final",date:sunday,court:"court-1",start:540,minutes:45}];
 const draw=drawForPlan(plan,divisions);
 assert.deepEqual(draw.skipped,["Team relay"]);
 assert.equal(draw.matches.length,18);
 const placements=generatePlan(plan,draw.matches);
 assert.equal(placements.length,18);
 const complete={...plan,placements};
 assert.ok(placements.every(x=>!placementIssue(complete,matchFor(draw,x.match),x,draw.matches)));
 assert.ok(placements.filter(p=>p.match.startsWith("seniors")).every(p=>p.date===saturday));
 assert.ok(placements.filter(p=>p.match.startsWith("open")).every(p=>p.date===sunday&&p.court==="court-1"&&p.start>=585));
 assert.equal(bookingIssue(complete,plan.bookings[0],draw.matches),null);
 assert.deepEqual(generatePlan(plan,draw.matches),placements);
});

test("manual placement, pins and rest checks survive a rebuild and flag stale slots",()=>{
 const plan=weekend(), d=division("senior","Seniors 50+");
 plan.rules=[{...defaultRule(d),days:[saturday]}];
 const draw=drawForPlan(plan,[d]), [first,,third]=draw.matches;
 const pinned={match:first.id,date:saturday,court:"court-2",start:570,pinned:true};
 const other={match:third.id,date:saturday,court:"court-1",start:580,pinned:false};
 assert.match(placementIssue({...plan,placements:[pinned]},third,other,draw.matches),/minimum rest/);
 assert.match(placementIssue(plan,first,{...pinned,date:sunday},draw.matches),/required window/);
 plan.placements=[pinned,other];
 const generated=generatePlan(plan,draw.matches);
 assert.equal(generated.length,6);
 assert.deepEqual(generated.find(p=>p.match===first.id),pinned);
 assert.notDeepEqual(generated.find(p=>p.match===third.id),other);
 assert.ok(generated.every(p=>!placementIssue({...plan,placements:generated},matchFor(draw,p.match),p,draw.matches)));
 plan.windows=plan.windows.filter(w=>w.date!==saturday||w.court!=="court-2");
 assert.deepEqual(generatePlan(plan,draw.matches).find(p=>p.match===first.id),pinned);
 assert.match(placementIssue(plan,first,pinned,draw.matches),/open court hours/);
 const changed=drawForPlan(plan,[{...d,capacity:5}]);
 plan.rules=[];
 const resized=drawForPlan(plan,[{...d,capacity:5}]);
 assert.ok(matchFor(changed,first.id));
 assert.equal(matchFor(resized,first.id),undefined);
 assert.match(placementIssue(plan,undefined,pinned,resized.matches),/no longer exists/);
});

test("one-day scheduling is respected unless the organiser explicitly enables splitting",()=>{
 const plan=weekend(), d=division("tiny","Tiny draw","singles","round-robin",3);
 plan.windows=[{date:saturday,court:"court-1",start:540,end:590},{date:sunday,court:"court-1",start:540,end:600}];
 const rule={...defaultRule(d),minutes:20,rest:10};
 plan.rules=[rule];
 let draw=drawForPlan(plan,[d]);
 assert.equal(generatePlan(plan,draw.matches).length,2);
 plan.rules=[{...rule,split:true}];
 draw=drawForPlan(plan,[d]);
 const placements=generatePlan(plan,draw.matches);
 assert.equal(placements.length,3);
 assert.equal(new Set(placements.map(p=>p.date)).size,2);
 assert.ok(placements.every(p=>!placementIssue({...plan,placements},matchFor(draw,p.match),p,draw.matches)));
});

test("validate scenario data, ISO dates, bounded draws and identifiers",()=>{
 const plan=weekend(), d=division("test","Four players","singles");
 const matches=drawForPlan(plan,[d]).matches;
 plan.placements=generatePlan(plan,matches);
 assert.deepEqual(parseScheduleBook({plans:[plan,{...plan,id:"later",name:"Later start"}]}).plans[0],plan);
 assert.equal(parseScheduleBook({plans:[plan,plan]}),null);
 assert.equal(parseScheduleBook({plans:[{...plan,days:[saturday,"2026-02-30"]}]}),null);
 assert.equal(parseScheduleBook({plans:[{...plan,windows:[{...plan.windows[0],end:1}]}]}),null);
 assert.equal(parseScheduleBook({plans:[{...plan,rules:[{...defaultRule(d),days:[saturday],preferred:sunday}]}]}),null);
 assert.equal(parseScheduleBook({plans:[{...plan,placements:[{...plan.placements[0],match:"personal-identifier"}]}]}),null);
 assert.equal(parseScheduleBook({plans:[{...plan,placements:[{...plan.placements[0],court:"unknown"}]}]}),null);
});

test("private D1 drafts are organisation-scoped, revision-checked and never touch publication",async t=>{
 const db=new DatabaseSync(":memory:");
 const binding=Symbol.for("__cloudflare-context__");
 globalThis[binding]={env:{WPU_DB:{prepare:q=>({bind:(...params)=>({all:async()=>({results:db.prepare(q).all(...params)})})})}}};
 t.after(()=>{db.close();delete globalThis[binding];});
 assert.equal(await scheduleReady(),false);
 for(const name of ["identity-foundation-v1","passwordless-auth-v1","passwordless-auth-v2","passwordless-auth-v3","event-studio-v1","event-sanction-v1","event-schedule-v1"]){
  db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8"));
 }
 assert.equal(await scheduleReady(),true);
 db.exec("INSERT INTO wpu_organisations(id,name,status) VALUES('one','Host','verified'),('two','Other','verified')");
 for(const [who,org] of [["host","one"],["other","two"]]){
  db.prepare("INSERT INTO wpu_persons(id,display_name,birth_date,gender) VALUES(?,?,?,?)").run(who,who,"1990-05-12","male");
  db.prepare("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)").run(who,who,who);
  db.prepare("INSERT INTO wpu_auth_emails(email_normalized,account_id,verified_at) VALUES(?,?,?)").run(who+"@example.org",who,"2026-01-01");
  db.prepare("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES(?,?,'organiser','organisation',?)").run(who,who,org);
 }
 const d=division(crypto.randomUUID(),"Singles","singles");
 const event=await createEvent("host","one",{title:"WPU rehearsal",date:saturday,venue:"Court hall",description:"",timezone:"Asia/Shanghai",activities:[],divisions:[d]});
 const first=await loadSchedule("host",event.id);
 assert.equal(first.revision,0);
 assert.equal(first.neverPublished,true);
 assert.deepEqual(first.book.plans[0].days,[saturday]);
 assert.equal(await loadSchedule("other",event.id),null);
 const plan=first.book.plans[0];
 plan.name="Private what-if scenario";
 plan.placements=generatePlan(plan,drawForPlan(plan,[d]).matches);
 assert.equal((await saveSchedule("other",event.id,0,first.book)).status,"missing");
 assert.equal((await saveSchedule("host",event.id,42,first.book)).status,"stale");
 assert.equal((await saveSchedule("host",event.id,0,first.book,event.revision+1)).status,"stale");
 assert.deepEqual(await saveSchedule("host",event.id,0,first.book,event.revision),{status:"ok",revision:1});
 assert.equal(await getPublicEvent(event.slug),null);
 assert.equal((await changeEvent("host",event.id,event.revision,"publish")).status,"ok");
 const publicBefore=await getPublicEvent(event.slug);
 assert.equal((await saveSchedule("host",event.id,1,{...first.book,publication:{stage:"private",windows:[]}},event.revision,true)).status,"stale","cannot activate a private plan after publication");
 const before=db.prepare("SELECT revision,published_revision,published_json FROM wpu_studio_events WHERE id=?").get(event.id);
 assert.equal((await saveSchedule("host",event.id,0,first.book)).status,"stale");
 assert.deepEqual(await saveSchedule("host",event.id,1,first.book),{status:"ok",revision:2});
 assert.deepEqual(await loadSchedule("host",event.id),{revision:2,eventRevision:event.revision,book:first.book});
 assert.deepEqual(await getPublicEvent(event.slug),publicBefore);
 assert.ok(!JSON.stringify(publicBefore).includes(plan.name));
 assert.deepEqual(db.prepare("SELECT revision,published_revision,published_json FROM wpu_studio_events WHERE id=?").get(event.id),before);
 const stagedEvent=await createEvent("host","one",{...event.draft,title:"Publication-first policy"},true);
 assert.equal((await loadSchedule("host",stagedEvent.id)).book.publication.stage,"private");
 assert.equal(Object.hasOwn(stagedEvent.draft,"_scheduleVisibility"),false);
 const savedDraft=await changeEvent("host",stagedEvent.id,stagedEvent.revision,"save",{...stagedEvent.draft,title:"Publication-first updated"});
 assert.equal(savedDraft.status,"ok");
 assert.equal((await changeEvent("host",stagedEvent.id,savedDraft.event.revision,"publish")).status,"ok");
 assert.equal((await loadSchedule("host",stagedEvent.id)).book.publication.stage,"private");
 assert.equal(Object.hasOwn((await getPublicEvent(stagedEvent.slug)).programme,"_scheduleVisibility"),false);
 db.exec("UPDATE wpu_role_assignments SET revoked_at='2026-01-01' WHERE id='host'");
 assert.equal((await saveSchedule("host",event.id,2,first.book)).status,"missing");
 assert.equal(await loadSchedule("host",event.id),null);
});

test("private publication is first-save only and preserves both legacy and explicit stages",()=>{
 const privateStage={stage:"private",windows:[]};
 const programme={stage:"programme",windows:[{division:"d",date:saturday,start:540,end:600}]};
 assert.deepEqual(initialSchedulePublication(undefined,0,true,false),privateStage);
 assert.equal(initialSchedulePublication(undefined,0,false,false),undefined);
 assert.equal(initialSchedulePublication(undefined,0,true,true),undefined);
 assert.equal(initialSchedulePublication(undefined,1,true,false),undefined);
 for(const previous of [privateStage,programme,{stage:"fixtures",windows:[]}])
  assert.equal(initialSchedulePublication(previous,1,true,false),previous);
});
