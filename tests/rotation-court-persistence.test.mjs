import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {initialiseRotationDraft,updateRotationDraft} from "../src/lib/tournaments/rotation-draft-service.ts";
import {courtPlanSnapshot,courtPlanReceipt,courtPlanSchemaReady,saveReviewedCourtPlan,sourceDigest} from "../src/lib/tournaments/rotation-court-persistence.ts";
test("private allocation review is scoped, revisioned, audited and rejected when any source changes",async t=>{
 const db=new DatabaseSync(":memory:"),binding=Symbol.for("__cloudflare-context__");
 globalThis[binding]={env:{WPU_DB:{prepare:sql=>({bind:(...args)=>({all:async()=>({results:db.prepare(sql).all(...args)})})})}}};
 t.after(()=>{delete globalThis[binding];db.close()});
 for(const n of ["identity-foundation-v1","passwordless-auth-v1","event-studio-v1","event-entries-v1","event-external-rosters-v1","event-organiser-roster-v1","private-roster-v1","event-schedule-v1","tournament-run-v1","private-team-tournament-v1","rotation-draft-v1","rotation-draft-v1"])db.exec(readFileSync(new URL("../database/wpu-"+n+".sql",import.meta.url),"utf8"));
 const exec=(sql,...args)=>db.prepare(sql).run(...args),rows=(sql,...args)=>db.prepare(sql).all(...args);
 for(const id of ["owner","stranger"]){
   exec("INSERT INTO wpu_persons(id,display_name) VALUES(?,?)",id,id);
   exec("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)",id,id,id);
   exec("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,datetime('now'))",id,id+"@test.invalid");
 }
 db.exec("INSERT INTO wpu_organisations(id,name,status) VALUES('org','Synthetic','verified');INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('role','owner','organiser','organisation','org')");
 const draft={title:"Fictional",date:"2030-01-01",timezone:"UTC",venue:"Fictional",description:"",activities:[],divisions:[{id:"div",kind:"rotational-doubles",format:"rotational-doubles",capacity:4,rotation:{rounds:1,courts:1,scoring:{bestOf:1,settings:{mode:"rally",target:11,margin:2}},standings:"win-rate"}}]};
 for(const event of ["event","untouched"])exec("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES(?,'org',?,?,'owner')",event,event,JSON.stringify(draft));
 const original=rows("SELECT * FROM wpu_studio_events ORDER BY id");
 const players=JSON.stringify(Array.from({length:4},(_,i)=>({id:"entry"+i,players:[{key:"p"+i,name:"Synthetic "+i}]})));
 exec("INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id) VALUES('event','div',1,'receipt',?,'owner')",players);
 assert.equal((await initialiseRotationDraft("owner","event","div",1)).status,"ready");
 exec("INSERT INTO wpu_event_schedule_drafts(event_id,revision,plan_json,actor_account_id) VALUES('event',1,'{}','owner')");
 const get=()=>courtPlanSnapshot("owner","event","div",1);
 const proposal={courtIds:["court-1"],bookings:[{fixture:"R1-M1",date:"2030-01-01",court:"Court 1",courtId:"court-1",start:540,minutes:20}]};
 assert.equal(await courtPlanSchemaReady(),true);
 assert.equal(await courtPlanSnapshot("stranger","event","div",1),undefined);
 const initial=await get();assert.equal(initial.savedRevision,0);
 assert.equal(await saveReviewedCourtPlan("stranger","event","div",1,initial,proposal),false);
 // Stale venue revision rejects write, including a race after preview.
 exec("UPDATE wpu_event_schedule_drafts SET revision=2 WHERE event_id='event'");
 assert.equal(await saveReviewedCourtPlan("owner","event","div",1,initial,proposal),false);
 const fresh=await get();assert.notEqual(courtPlanReceipt("event","div",1,initial,proposal),courtPlanReceipt("event","div",1,fresh,proposal));
 const attempts=await Promise.all([1,2].map(()=>saveReviewedCourtPlan("owner","event","div",1,fresh,proposal)));
 assert.deepEqual(attempts.sort(),[1,false].sort());
 const saved=await get();assert.equal(saved.savedRevision,1);assert.equal(saved.savedDigest,sourceDigest(saved.snapshot));
 assert.equal(await saveReviewedCourtPlan("owner","event","div",1,saved,proposal),false);
 // A peer team revision invalidates the saved recommendation.
 exec("INSERT INTO wpu_private_team_editions(event_id,revision,actor_account_id,action,state_json) VALUES('event',1,'owner','synthetic','{}')");
 const changed=await get();assert.notEqual(changed.savedDigest,sourceDigest(changed.snapshot));
 assert.equal(await saveReviewedCourtPlan("owner","event","div",1,saved,proposal),false);
 assert.equal(await saveReviewedCourtPlan("owner","event","div",1,changed,proposal),2);
 assert.deepEqual(rows("SELECT revision,schedule_revision FROM wpu_rotation_court_plan_audit ORDER BY revision").map(r=>[r.revision,r.schedule_revision]),[[1,2],[2,2]]);
 assert.equal((await updateRotationDraft("owner","event","div",1,1,{action:"start",fixture:"R1-M1"})).status,"ready");
 const started=await get();assert.equal(await saveReviewedCourtPlan("owner","event","div",1,started,proposal),false);
 assert.deepEqual(rows("SELECT * FROM wpu_studio_events ORDER BY id"),original);
 assert.equal(rows("SELECT * FROM wpu_tournament_runs").length,0);
 assert.equal(rows("SELECT * FROM wpu_event_registration").length,0);
});
