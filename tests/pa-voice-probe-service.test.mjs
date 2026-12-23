import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {executeVoiceProbe,probeConfig,probeState,validProbeBody} from "../src/lib/scheduling/pa-voice-probe-service.ts";
const config=(account,expiry)=>({WPU_PA_PROBE_ACCOUNT:account,WPU_PA_PROBE_GATEWAY:"default",WPU_PA_PROBE_EXPIRES:expiry});
const expiry=ms=>new Date(Date.now()+ms).toISOString().replace(".000Z","Z").replace(/\.\d{3}Z$/,"Z");
test("probe defaults disabled and cannot open an indefinite or malformed allowance",()=>{
  const id=randomUUID();
  assert.equal(probeConfig(undefined),null);
  assert.equal(probeConfig(config(id,expiry(-60000))),null);
  assert.equal(probeConfig(config(id,expiry(3600000))),null);
  assert.equal(probeConfig(config("anyone",expiry(300000))),null);
  assert.equal(probeConfig({...config(id,expiry(300000)),WPU_PA_PROBE_GATEWAY:"https://bad.test/"}),null);
  assert.equal(probeConfig(config(id,expiry(300000))).account,id);
  assert.equal(validProbeBody({sample:"fixed-fictional"}),true);
  for(const payload of [null,{}, {sample:"arbitrary"}, {sample:"fixed-fictional",text:"real player"}, {sample:"fixed-fictional",eventId:"real"}])assert.equal(validProbeBody(payload),false);
});
test("persistent claim rejects another organiser, revoked scope, missing schema and concurrent requests, with no sporting data writes",async()=>{
  const db=new DatabaseSync(":memory:"),id=randomUUID(),other=randomUUID(),ctx=Symbol.for("__cloudflare-context__");
  db.exec(`CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE wpu_auth_emails(account_id TEXT,verified_at TEXT);
    CREATE TABLE wpu_organisations(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE wpu_role_assignments(account_id TEXT,scope_type TEXT,scope_id TEXT,role TEXT,revoked_at TEXT);
    CREATE TABLE sporting_sentinel(id TEXT PRIMARY KEY,score INTEGER);
    INSERT INTO sporting_sentinel VALUES('protected',7);
    INSERT INTO wpu_organisations VALUES('one','verified');`);
  for(const a of [id,other]){
    db.prepare("INSERT INTO wpu_accounts VALUES(?,'active')").run(a);
    db.prepare("INSERT INTO wpu_auth_emails VALUES(?,'verified')").run(a);
    db.prepare("INSERT INTO wpu_role_assignments VALUES(?,'organisation','one','organiser',NULL)").run(a);
  }
  let calls=0;
  const binding={prepare:sql=>({bind:(...params)=>({all:async()=>({results:db.prepare(sql).all(...params)})})})};
  const ai={run:async(model,input,options)=>{calls++;assert.equal(model,"minimax/speech-2.8-turbo");assert.equal(options.gateway.id,"default");assert.match(input.text,/演练通知/);return {state:"Completed",result:{audio:"https://untrusted.invalid/private-path?token=not-stored"}};}};
  globalThis[ctx]={env:{...config(id,expiry(300000)),WPU_DB:binding,WPU_REHEARSAL_AI:ai}};
  try{
    assert.equal(await probeState(id),null);
    await assert.rejects(executeVoiceProbe(id));
    db.exec(readFileSync(new URL("../database/wpu-pa-voice-probe-v1.sql",import.meta.url),"utf8"));
    assert.equal(await probeState(other),null);
    assert.equal(await executeVoiceProbe(other),null);
    db.prepare("UPDATE wpu_role_assignments SET revoked_at='revoked' WHERE account_id=?").run(id);
    assert.equal(await probeState(id),null);
    assert.equal(await executeVoiceProbe(id),null);
    db.prepare("UPDATE wpu_role_assignments SET revoked_at=NULL WHERE account_id=?").run(id);
    assert.equal(await probeState(id),"ready");
    assert.equal(calls,0);
    const both=await Promise.all([executeVoiceProbe(id),executeVoiceProbe(id)]);
    assert.equal(calls,1);
    assert.equal(both.filter(Boolean).length,1);
    assert.deepEqual(both.find(Boolean),{status:"origin-unapproved",origin:"https://untrusted.invalid"});
    assert.equal(await probeState(id),"origin-unapproved");
    assert.equal(await executeVoiceProbe(id),null);
    assert.equal(calls,1);
    assert.deepEqual(Object.keys(db.prepare("SELECT * FROM wpu_pa_voice_probe").get()).sort(),["completed_at","probe_key","reserved_at","status"]);
    assert.equal(db.prepare("SELECT score FROM sporting_sentinel").get().score,7);
  }finally{delete globalThis[ctx];db.close();}
});
