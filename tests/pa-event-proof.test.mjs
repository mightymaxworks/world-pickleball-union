import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {paDispatchFixtureAllowed,paEventProofSQL,paEventProofScope,readPaEventProof} from "../src/lib/scheduling/pa-event-proof.ts";
import {pilotEventId,firstEndToEndAcceptanceId,finalAcceptanceDraftId} from "../src/lib/events/tournament-test-event.ts";
const fixture=pilotEventId("00000000-0000-4000-8000-111111111111");
const another=pilotEventId("00000000-0000-4000-8000-222222222222");
const context=Symbol.for("__cloudflare-context__");
function database(){
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE wpu_studio_events(id,organisation_id,slug,revision,published_revision,published_json);
 CREATE TABLE wpu_studio_event_archives(event_id);
 CREATE TABLE wpu_organisations(id,status);
 CREATE TABLE wpu_role_assignments(account_id,scope_type,scope_id,role,revoked_at);
 CREATE TABLE wpu_auth_emails(account_id,verified_at);
 CREATE TABLE wpu_accounts(id,person_id,status);
 CREATE TABLE wpu_event_schedule_drafts(event_id,revision);
 CREATE TABLE wpu_tournament_runs(event_id,division_id,revision,public_revision,state_json);
 CREATE TABLE wpu_event_registration(event_id,division_id,kind,event_date,time_zone,fee_minor,paused,closes_at);
 CREATE TABLE wpu_event_entries(event_id,id,division_id,lead_id,partner_id,status);
 CREATE TABLE wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json);
 CREATE TABLE wpu_event_launch_readiness(event_id,draw_check,courts_check,score_check,confirmed_basis,confirmed_at);
 CREATE TABLE wpu_private_team_editions(event_id,revision,state_json);
 CREATE TABLE wpu_rotation_active_allocations(event_id,division_id,revision,active);
 CREATE TABLE wpu_tournament_hosts(organisation_id,account_id,revision,state);
 CREATE TABLE test_dispatch(event_id,code,status,PRIMARY KEY(event_id,code));
 INSERT INTO wpu_organisations VALUES('org','verified'),('other','verified');
 INSERT INTO wpu_accounts VALUES('organiser','organiser-person','active'),('official','person-1','active'),('outside','outside-person','active');
 INSERT INTO wpu_role_assignments VALUES('organiser','organisation','org','organiser',NULL),('outside','organisation','other','organiser',NULL);
 INSERT INTO wpu_auth_emails VALUES('organiser','verified'),('outside','verified');
 INSERT INTO wpu_studio_events VALUES('${fixture}','org','fictional',2,2,'{}'),('${another}','other','other-fixture',1,1,'{}');
 INSERT INTO wpu_event_schedule_drafts VALUES('${fixture}',3),('${another}',1);
 INSERT INTO wpu_tournament_runs VALUES('${fixture}','singles',7,7,'{"matches":[{"official":{"account":"official"}}]}');
 INSERT INTO wpu_event_registration VALUES('${fixture}','singles','singles','2027-01-16','Asia/Shanghai',0,1,0);
 INSERT INTO wpu_event_entries VALUES('${fixture}','entry','singles','p1',NULL,'confirmed');
 INSERT INTO wpu_event_external_rosters VALUES('${fixture}','doubles',2,'receipt','[{"id":"pair","players":[{"key":"key-a","passport":{"person":"p2"}}]}]');
 INSERT INTO wpu_event_launch_readiness VALUES('${fixture}','draw','courts','score','basis','confirmed');
 INSERT INTO wpu_private_team_editions VALUES('${fixture}',1,'{"tournament":{"fixtures":[]}}');
 INSERT INTO wpu_rotation_active_allocations VALUES('${fixture}','rotation',2,1);
 INSERT INTO wpu_tournament_hosts VALUES('org','organiser',1,'approved');
 `);
 globalThis[context]={env:{WPU_DB:{prepare:sql=>({bind:(...params)=>({all:async()=>({results:db.prepare(sql).all(...params)})})})}}};
 return db;
}
test("dispatch opt-in denies all existing acceptance events and any other fixture",()=>{
 assert.equal(paDispatchFixtureAllowed(fixture,fixture),true);
 assert.equal(paDispatchFixtureAllowed(fixture,another),false);
 assert.equal(paDispatchFixtureAllowed(fixture,undefined),false);
 for(const id of [firstEndToEndAcceptanceId,finalAcceptanceDraftId,"6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7"])assert.equal(paDispatchFixtureAllowed(id,id),false);
});
test("single statement event proof rejects stale readiness before an atomic write",async()=>{
 const db=database();
 try{
  assert.equal(await readPaEventProof("outside",fixture,fixture),null);
  assert.equal(await readPaEventProof("organiser",another,fixture),null);
  const proof=await readPaEventProof("organiser",fixture,fixture);
  assert.ok(proof);
  const claim=(expected,code="DEMO-1")=>db.prepare(`INSERT INTO test_dispatch
    SELECT e.id,?,'held' FROM wpu_studio_events e WHERE e.id=? AND ${paEventProofScope} AND ${paEventProofSQL}=?
    ON CONFLICT DO NOTHING RETURNING event_id`).all(code,fixture,"organiser",expected);
  // Unrelated fixture changes must not invalidate a scoped proof.
  db.prepare("UPDATE wpu_event_schedule_drafts SET revision=2 WHERE event_id=?").run(another);
  assert.equal(await readPaEventProof("organiser",fixture,fixture),proof);
  // Every readiness-relevant mutation invalidates the same old proof.
  const mutations=[
    "UPDATE wpu_studio_events SET revision=3 WHERE id='"+fixture+"'",
    "UPDATE wpu_event_schedule_drafts SET revision=4 WHERE event_id='"+fixture+"'",
    "UPDATE wpu_tournament_runs SET revision=8",
    "UPDATE wpu_event_registration SET time_zone='Asia/Singapore'",
    "UPDATE wpu_event_entries SET status='withdrawn'",
    "UPDATE wpu_event_external_rosters SET entries_json='[{\"id\":\"pair\",\"players\":[{\"key\":\"key-a\",\"passport\":{\"person\":\"p3\"}}]}]'",
    "UPDATE wpu_event_launch_readiness SET confirmed_basis=NULL",
    "INSERT INTO wpu_private_team_editions VALUES('"+fixture+"',2,'{}')",
    "UPDATE wpu_rotation_active_allocations SET revision=3",
    "UPDATE wpu_accounts SET person_id='person-2' WHERE id='official'",
    "UPDATE wpu_tournament_hosts SET state='changes'",
  ];
  for(const mutation of mutations){
    const before=await readPaEventProof("organiser",fixture,fixture);
    db.exec("SAVEPOINT mutation");db.exec(mutation);
    assert.notEqual(await readPaEventProof("organiser",fixture,fixture),before,mutation);
    assert.deepEqual(claim(before),[],mutation);
    db.exec("ROLLBACK TO mutation; RELEASE mutation");
  }
  assert.equal(claim(proof).length,1);
  assert.deepEqual(claim(proof),[]);
  const begin=()=>db.prepare(`UPDATE test_dispatch SET status='playing'
    WHERE event_id=? AND code='DEMO-1' AND status='held'
    AND EXISTS (SELECT 1 FROM wpu_studio_events e WHERE e.id=test_dispatch.event_id AND ${paEventProofScope} AND ${paEventProofSQL}=?)
    RETURNING status`).all(fixture,"organiser",proof);
  db.exec("SAVEPOINT court_move; UPDATE wpu_event_schedule_drafts SET revision=99 WHERE event_id='"+fixture+"'");
  assert.deepEqual(begin(),[]);
  db.exec("ROLLBACK TO court_move; RELEASE court_move");
  assert.equal(begin().length,1);
  assert.deepEqual(begin(),[]);
  db.exec("SAVEPOINT archive; INSERT INTO wpu_studio_event_archives VALUES('"+fixture+"')");
  assert.equal(await readPaEventProof("organiser",fixture,fixture),null);
  assert.deepEqual(claim(proof,"DEMO-2"),[]);
  db.exec("ROLLBACK TO archive; RELEASE archive");
  db.exec("UPDATE wpu_role_assignments SET revoked_at='revoked' WHERE account_id='organiser'");
  assert.equal(await readPaEventProof("organiser",fixture,fixture),null);
  assert.deepEqual(claim(proof,"DEMO-2"),[]);
  assert.equal(db.prepare("SELECT count(*) n FROM test_dispatch").get().n,1);
 }finally{delete globalThis[context];db.close();}
});
