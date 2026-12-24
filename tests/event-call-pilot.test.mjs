import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
const schema=readFileSync(new URL("../database/wpu-event-call-pilot-v1.sql",import.meta.url),"utf8");
test("additive call migration preserves existing events, only enrolled fixture can store a call, retries are unique and acknowledgment is per account",()=>{
 const d=new DatabaseSync(":memory:");
 try{
  d.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY);
  CREATE TABLE wpu_player_inbox_scopes(event_id TEXT PRIMARY KEY REFERENCES wpu_studio_events(id));
  CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY);
  INSERT INTO wpu_studio_events VALUES('manshi'),('harbour'),('old-acceptance'),('new-pilot');
  INSERT INTO wpu_player_inbox_scopes VALUES('new-pilot');
  INSERT INTO wpu_accounts VALUES('host'),('one'),('two');`);
  d.exec(schema);
  assert.equal(d.prepare("SELECT count(*) n FROM wpu_event_call_notices").get().n,0);
  const insert=d.prepare("INSERT INTO wpu_event_call_notices(event_id,division_id,fixture_id,code,day,court,scheduled_time,issuer,recipients) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id");
  const values=["singles","1-1","DEMO-1","2027-01-16","Court 1","09:00","host",'["p1","p2"]'];
  for(const event of ["manshi","harbour","old-acceptance"])assert.throws(()=>insert.all(event,...values),/FOREIGN KEY/);
  const [notice]=insert.all("new-pilot",...values);
  assert.match(notice.id,/^[a-f0-9]{32}$/);
  assert.equal(insert.all("new-pilot",...values).length,0);
  const ack=d.prepare("INSERT INTO wpu_event_call_acks(call_id,account_id) VALUES (?,?) ON CONFLICT DO NOTHING");
  ack.run(notice.id,"one");ack.run(notice.id,"one");
  assert.equal(d.prepare("SELECT count(*) n FROM wpu_event_call_acks").get().n,1);
  ack.run(notice.id,"two");
  assert.equal(d.prepare("SELECT count(*) n FROM wpu_event_call_acks").get().n,2);
  assert.deepEqual(d.prepare("SELECT id FROM wpu_studio_events ORDER BY id").all().map(r=>r.id),["harbour","manshi","new-pilot","old-acceptance"]);
  assert.equal(d.prepare("SELECT count(*) n FROM wpu_player_inbox_scopes").get().n,1);
  assert.deepEqual(d.prepare("PRAGMA foreign_key_check").all(),[]);
 }finally{d.close();}
});
