import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { closeoutBlock } from "../src/lib/tournaments/event-closeout.ts";

const ready={id:"d",name:"Singles",kind:"mens-singles",format:"pools",registered:1,locked:1,liveRevision:6,
  verifiedRevision:6,total:8,missingScores:0,missingCourts:0,drawLocked:1};
test("every stage of a published division has a clear closeout gate",()=>{
  for(const [patch,block] of [
    [{kind:"team"},"unsupported"],[{format:"single-elimination"},"unsupported"],[{registered:0},"setup"],[{locked:0},"roster"],
    [{liveRevision:7},"correction"],[{verifiedRevision:null,missingScores:1},"scores"],[{missingCourts:1},"scores"],
    [{verifiedRevision:null,drawLocked:0},"draw"],[{verifiedRevision:null},"publish"],[{},null],
    [{format:"round-robin",drawLocked:0},null],
  ])assert.equal(closeoutBlock({...ready,...patch}),block);
});

test("closeout receipts preserve the actor, edition and signed versions and are append-only",()=>{
  const db=new DatabaseSync(":memory:");
  try{
    db.exec("CREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY); CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY); INSERT INTO wpu_accounts VALUES('organiser'); INSERT INTO wpu_studio_events VALUES('event');");
    db.exec(readFileSync(new URL("../database/wpu-event-closeout-v1.sql",import.meta.url),"utf8"));
    const append=db.prepare("INSERT INTO wpu_event_closeouts(event_id,edition,actor_account_id,basis_json) VALUES(?,?,?,?)");
    append.run("event",1,"organiser",JSON.stringify({publication:1,divisions:[ready]}));
    assert.throws(()=>append.run("event",1,"organiser",'{"divisions":[]}'),/UNIQUE/);
    append.run("event",2,"organiser",JSON.stringify({publication:1,divisions:[{...ready,liveRevision:8,verifiedRevision:8}]}));
    assert.throws(()=>db.exec("UPDATE wpu_event_closeouts SET actor_account_id='organiser'"),/append-only/);
    assert.throws(()=>db.exec("DELETE FROM wpu_event_closeouts"),/append-only/);
    assert.deepEqual(db.prepare("SELECT json_extract(basis_json,'$.divisions[0].verifiedRevision') AS revision FROM wpu_event_closeouts ORDER BY edition").all().map(r=>r.revision),[6,8]);
  }finally{db.close();}
});
