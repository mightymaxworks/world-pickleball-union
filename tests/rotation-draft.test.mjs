import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {initialiseRotationDraft,loadRotationDraft,updateRotationDraft} from "../src/lib/tournaments/rotation-draft-service.ts";
const input={players:Array.from({length:12},(_,i)=>"person"+i),courts:3,rounds:6};
const format={bestOf:1,settings:{mode:"rally",target:11,margin:2}};
test("rotation draft scoped to verified organiser and exact event/format/revision; atomic audit and no existing-event writes",async t=>{
 const db=new DatabaseSync(":memory:");const key=Symbol.for("__cloudflare-context__");
 let intercept;
 globalThis[key]={env:{WPU_DB:{prepare:sql=>({bind:(...args)=>({all:async()=>{if(intercept)intercept(sql);return {results:db.prepare(sql).all(...args)}}})})}}};
 t.after(()=>{delete globalThis[key];db.close();});
 const apply=name=>db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8"));
 for(const n of ["identity-foundation-v1","passwordless-auth-v1","event-studio-v1","event-entries-v1","event-external-rosters-v1","event-organiser-roster-v1","private-roster-v1"])apply(n);
 for(const id of ["owner","stranger"]){
   db.prepare("INSERT INTO wpu_persons(id,display_name) VALUES(?,?)").run(id,id);
   db.prepare("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)").run(id,id,id);
   db.prepare("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,datetime('now'))").run(id,id+"@test.invalid");
 }
 db.exec("INSERT INTO wpu_organisations(id,name,status) VALUES('org','Synthetic','verified');INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('role','owner','organiser','organisation','org')");
 const createEvent=(id,kind)=>db.prepare("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES(?,'org',?,?,'owner')").run(id,id,JSON.stringify({title:"Synthetic event",date:"2027-01-02",timezone:"Asia/Singapore",venue:"Synthetic",description:"",activities:[],divisions:[{id:"div",kind,format:kind,capacity:12,...(kind==="rotational-doubles"?{rotation:{rounds:6,courts:3,scoring:{bestOf:1,settings:{mode:"rally",target:11,margin:2}},standings:"win-rate"}}:{})}]}));
 createEvent("rotation","rotational-doubles");createEvent("old-fixed","doubles");createEvent("old-team","team");
 createEvent("wrapped","rotational-doubles");
 db.prepare("UPDATE wpu_studio_events SET draft_json=? WHERE id='wrapped'").run(JSON.stringify({programme:{divisions:[{id:"div",kind:"rotational-doubles",format:"rotational-doubles"}]}}));
 const snapshot=db.prepare("SELECT * FROM wpu_studio_events ORDER BY id").all();
 assert.equal((await initialiseRotationDraft("owner","rotation","div",1)).status,"unavailable");
 apply("rotation-draft-v1");apply("rotation-draft-v1");
 const entries=JSON.stringify(input.players.map((key,i)=>({id:"entry"+i,players:[{key,name:"Fictional "+i}]})));
 db.prepare("INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id) VALUES('rotation','div',1,'receipt',?,'owner')").run(entries);
 
 for(const [account,event,division,revision] of [["stranger","rotation","div",1],["owner","old-fixed","div",1],["owner","old-team","div",1],["owner","wrapped","div",1],["owner","rotation","wrong",1],["owner","rotation","div",2]])
   assert.equal((await initialiseRotationDraft(account,event,division,revision)).status,"unavailable");
 const created=await initialiseRotationDraft("owner","rotation","div",1,{...input,players:["forged"],rounds:1,courts:1},{bestOf:5,settings:{mode:"rally",target:21,margin:2}});
 assert.equal(created.status,"ready");assert.deepEqual(created.run.players,[...input.players].sort());assert.equal(created.run.rounds.length,6);assert.equal(created.run.courts,3);assert.equal(created.run.scoring.bestOf,1);assert.equal((await initialiseRotationDraft("owner","rotation","div",1)).status,"conflict");
 assert.equal(await loadRotationDraft("stranger","rotation","div",1),undefined);
 const score={action:"score",fixture:"R1-M1",outcome:{kind:"score",a:11,b:7}};
 const concurrent=await Promise.all([updateRotationDraft("owner","rotation","div",1,1,score),updateRotationDraft("owner","rotation","div",1,1,score)]);
 assert.equal(concurrent.filter(r=>r.status==="ready").length,1);assert.equal(concurrent.filter(r=>r.status==="conflict").length,1);
 const correction=await updateRotationDraft("owner","rotation","div",1,2,{action:"correct",fixture:"R1-M1",outcome:{kind:"score",a:7,b:11},reason:"Test correction"});
 assert.equal(correction.status,"ready");assert.equal((await loadRotationDraft("owner","rotation","div",1)).revision,3);
 assert.deepEqual(db.prepare("SELECT revision,action FROM wpu_rotation_draft_audit ORDER BY revision").all().map(x=>[x.revision,x.action]),[[1,"create"],[2,"score"],[3,"correct"]]);
 assert.deepEqual(JSON.parse(db.prepare("SELECT detail_json FROM wpu_rotation_draft_audit WHERE revision=3").get().detail_json).previous,[[11,7]]);
 assert.deepEqual(db.prepare("SELECT * FROM wpu_studio_events ORDER BY id").all(),snapshot);
 // Simulate replacement after the service read the roster but before UPDATE.
 intercept=sql=>{if(sql.startsWith("UPDATE wpu_rotation_drafts")){
   intercept=undefined;
   db.exec("DELETE FROM wpu_event_external_rosters WHERE event_id='rotation'");
   db.prepare("INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id) VALUES('rotation','div',1,'receipt',?,'owner')").run(entries.replace("Fictional 0","Changed in flight"));
 }};
 assert.equal((await updateRotationDraft("owner","rotation","div",1,3,{action:"start",fixture:"R1-M2"})).status,"conflict");
 db.exec("DELETE FROM wpu_event_external_rosters WHERE event_id='rotation'");
 assert.equal(await loadRotationDraft("owner","rotation","div",1),undefined);
 db.prepare("INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id) VALUES('rotation','div',1,'receipt',?,'owner')").run(entries.replace("Fictional 0","Changed"));
 assert.equal(await loadRotationDraft("owner","rotation","div",1),undefined);
 assert.equal((await updateRotationDraft("owner","rotation","div",1,3,{action:"start",fixture:"R1-M2"})).status,"unavailable");
 db.exec("UPDATE wpu_role_assignments SET revoked_at=datetime('now') WHERE id='role'");
 assert.equal(await loadRotationDraft("owner","rotation","div",1),undefined);
 assert.equal((await updateRotationDraft("owner","rotation","div",1,3,{action:"start",fixture:"R1-M2"})).status,"unavailable");
 assert.equal(db.prepare("SELECT count(*) n FROM wpu_rotation_draft_audit").get().n,3);
});
