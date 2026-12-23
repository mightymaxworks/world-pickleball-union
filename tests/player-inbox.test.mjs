import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {inboxReadSQL,inboxReceiptSQL} from "../src/lib/player-updates/inbox-source.ts";
import {inboxKinds,inboxCopy,isNoticeId} from "../src/lib/player-updates/inbox-model.ts";
const schema=readFileSync(new URL("../database/wpu-player-inbox-v1.sql",import.meta.url),"utf8");
const pilot="a2d2e9d7-7a58-8abc-9123-000000000001",old="a2d2e9d7-7a58-8abc-9123-000000000002",real="real-event";
const div="singles-a";
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE wpu_persons(id TEXT PRIMARY KEY);
 CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY,person_id TEXT,status TEXT);
 CREATE TABLE wpu_auth_emails(account_id TEXT,verified_at TEXT);
 CREATE TABLE wpu_player_profiles(person_id TEXT PRIMARY KEY);
 CREATE TABLE wpu_organisations(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY,organisation_id TEXT,slug TEXT,published_json TEXT,draft_json TEXT);
 CREATE TABLE wpu_event_registration(event_id TEXT,division_id TEXT,PRIMARY KEY(event_id,division_id));
 CREATE TABLE wpu_event_entries(id TEXT PRIMARY KEY,event_id TEXT,division_id TEXT,status TEXT,lead_id TEXT,partner_id TEXT,hold_until INTEGER);
 CREATE TABLE wpu_event_schedule_drafts(event_id TEXT PRIMARY KEY,plan_json TEXT);
 CREATE TABLE wpu_tournament_runs(event_id TEXT,division_id TEXT,state_json TEXT,public_json TEXT,public_revision INTEGER,PRIMARY KEY(event_id,division_id));
 CREATE TABLE wpu_tournament_run_audit(event_id TEXT,division_id TEXT,revision INTEGER,action TEXT,detail_json TEXT,PRIMARY KEY(event_id,division_id,revision));
 INSERT INTO wpu_persons VALUES('p1'),('p2'),('p3');
 INSERT INTO wpu_accounts VALUES('a','p1','active'),('b','p2','active'),('c','p3','active'),('unverified','p1','active'),('suspended','p1','suspended');
 INSERT INTO wpu_auth_emails VALUES('a','verified'),('b','verified'),('c','verified'),('unverified',NULL),('suspended','verified');
 INSERT INTO wpu_player_profiles VALUES('p1'),('p2'),('p3');
 INSERT INTO wpu_organisations VALUES('organiser-pilot:fictional','verified'),('real','verified');
 INSERT INTO wpu_studio_events VALUES('${old}','organiser-pilot:fictional','old','{}','{}');
 `);
 db.exec(schema);
 db.prepare("INSERT INTO wpu_studio_events VALUES(?,?,?,?,?)").run(pilot,"organiser-pilot:fictional","new-fictional","{}","{}");
 db.prepare("INSERT INTO wpu_studio_events VALUES(?,?,?,?,?)").run(real,"real","real","{}","{}");
 for(const e of [pilot,old,real])db.prepare("INSERT INTO wpu_event_registration VALUES(?,?)").run(e,div);
 const add=(id,e,status="confirmed",lead="p1",partner=null)=>db.prepare("INSERT INTO wpu_event_entries(id,event_id,division_id,status,lead_id,partner_id) VALUES(?,?,?,?,?,?)").run(id,e,div,status,lead,partner);
 return {db,add,read:account=>db.prepare(inboxReadSQL).all(account),receipt:(account,id)=>db.prepare(inboxReceiptSQL).all(account,id)};
}
test("only future reserved pilot scopes; atomic transitions, correct recipient, read isolation and no duplicate retries",()=>{
 const {db,add,read,receipt}=fixture();
 try{
  assert.deepEqual(db.prepare("SELECT event_id FROM wpu_player_inbox_scopes").all().map(x=>x.event_id),[pilot]);
  add("legacy",old);add("real",real);
  assert.equal(read("a").length,0);
  db.exec("BEGIN");add("rolled-back",pilot);db.exec("ROLLBACK");
  assert.equal(read("a").length,0);
  add("own",pilot,"invited");
  const first=read("a")[0];assert.equal(first.kind,"invited");assert.ok(isNoticeId(first.id));
  assert.equal(read("b").length,0);assert.equal(receipt("b",first.id).length,0);
  db.exec("UPDATE wpu_event_entries SET status='confirmed',partner_id='p2' WHERE id='own'");
  const a=read("a"),b=read("b");
  assert.deepEqual(a.map(x=>x.kind),["confirmed","invited"]);assert.equal(a[1].previous,1);assert.equal(b.length,1);
  assert.equal(receipt("a",a[0].id).length,1);assert.equal(receipt("a",a[0].id).length,1);
  assert.equal(read("a")[0].read,1);assert.equal(read("b")[0].read,0);
  db.exec("UPDATE wpu_event_entries SET status='confirmed',partner_id='p2' WHERE id='own'");
  assert.equal(read("a").length,2);assert.equal(read("b").length,1);
  db.exec("UPDATE wpu_event_entries SET partner_id='p3' WHERE id='own'");
  assert.equal(read("b").length,0);assert.equal(receipt("b",b[0].id).length,0);assert.equal(read("c")[0].kind,"confirmed");
  for(const forbidden of ["unverified","suspended","missing","a' OR 1=1 --"]){assert.equal(read(forbidden).length,0);assert.equal(receipt(forbidden,a[0].id).length,0);}
  db.exec("UPDATE wpu_organisations SET status='pending' WHERE id='organiser-pilot:fictional'");
  assert.equal(read("a").length,0);assert.equal(receipt("a",a[0].id).length,0);
 }finally{db.close();}
});
test("only committed affected published schedule changes and verified result revisions; older messages cannot imply current court",()=>{
 const {db,add,read,receipt}=fixture();
 try{
  add("own",pilot,"confirmed","p1","p2");add("other",pilot,"confirmed","p3");
  db.prepare("INSERT INTO wpu_tournament_runs VALUES(?,?,?,?,?)").run(pilot,div,JSON.stringify({pairs:[{id:"own"},{id:"other"}]}),null,null);
  const audit=(revision,action,detail)=>db.prepare("INSERT INTO wpu_tournament_run_audit VALUES(?,?,?,?,?)").run(pilot,div,revision,action,JSON.stringify(detail));
  const change={notices:[{entries:["own"],after:{court:"Court 9",time:"12:00"}},{entries:["own"],after:{court:"Court 9",time:"12:00"}}]};
  db.prepare("UPDATE wpu_studio_events SET draft_json=? WHERE id=?").run(JSON.stringify({_scheduleVisibility:"staged-v1"}),pilot);
  audit(1,"schedule",change);assert.equal(read("a").length,1);
  db.prepare("INSERT INTO wpu_event_schedule_drafts VALUES(?,?)").run(pilot,JSON.stringify({publication:{stage:"fixtures"}}));
  db.exec("BEGIN");audit(2,"schedule",change);db.exec("ROLLBACK");assert.equal(read("a").length,1);
  audit(2,"schedule",change);
  assert.deepEqual(read("a").map(x=>x.kind),["schedule-changed","confirmed"]);assert.equal(read("b")[0].kind,"schedule-changed");assert.equal(read("c").length,1);
  assert.equal(receipt("c",read("a")[0].id).length,0);
  audit(3,"schedule",change);assert.equal(read("a")[1].previous,1);
  db.prepare("UPDATE wpu_event_schedule_drafts SET plan_json=? WHERE event_id=?").run(JSON.stringify({publication:{stage:"private"}}),pilot);
  assert.deepEqual(read("a").map(x=>x.kind),["confirmed"]);
  audit(4,"score",{});assert.equal(read("a").length,1);
  db.prepare("UPDATE wpu_tournament_runs SET public_json='{}',public_revision=5 WHERE event_id=?").run(pilot);
  audit(5,"publish",{});assert.equal(read("a")[0].kind,"results");assert.equal(read("b")[0].kind,"results");assert.equal(read("c")[0].kind,"results");
  db.prepare("UPDATE wpu_tournament_runs SET public_revision=6 WHERE event_id=?").run(pilot);
  audit(6,"publish",{});assert.equal(read("a")[0].kind,"results-corrected");assert.equal(read("a")[1].previous,1);
  assert.equal(read("a").some(x=>Object.hasOwn(x,"state_json")),false);
  db.prepare("UPDATE wpu_studio_events SET published_json=NULL WHERE id=?").run(pilot);
  assert.equal(read("a").length,0);
 }finally{db.close();}
});
test("all native inbox kinds have English and Mandarin copy; opaque IDs and two databases are independent",()=>{
 assert.deepEqual(Object.keys(inboxCopy.en.kinds).sort(),[...inboxKinds].sort());
 assert.deepEqual(Object.keys(inboxCopy["zh-Hans"].kinds).sort(),[...inboxKinds].sort());
 assert.ok(Object.values(inboxCopy["zh-Hans"].kinds).every(v=>/[\p{Script=Han}]/u.test(v)));
 const one=fixture(),two=fixture();
 try{one.add("first",pilot);assert.equal(two.read("a").length,0);assert.equal(two.receipt("a",one.read("a")[0].id).length,0);}
 finally{one.db.close();two.db.close();}
});
