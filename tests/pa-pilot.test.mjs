import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {initialPaState,normalizePaState,paSnapshot,paUnresolved,transitionPa,leaseMs,parsePaAction} from "../src/lib/scheduling/pa-pilot.ts";
import {naturalPilotVoice,voiceInput,voiceModel} from "../src/lib/scheduling/pa-voice.ts";
import {actOnPaPilot,readPaPilot,paPilotAvailable} from "../src/lib/scheduling/pa-pilot-service.ts";
const terminal=randomUUID(),other=randomUUID(),token=randomUUID(),now=1_000_000;
const arm=(mode="visual",voice="en")=>transitionPa(initialPaState(),{action:"arm",mode,voice},now,token).state;
const claim=(s,device=terminal)=>transitionPa(s,{action:"claim",device},now,token);
test("single lease; terminal and token fencing, stage ordering and one final receipt",()=>{
  const first=claim(arm());assert.equal(first.claim.row.code,"DEMO-02");
  assert.equal(claim(first.state,other).error,"busy");
  assert.equal(transitionPa(first.state,{action:"ack",device:terminal,token,outcome:"visual-only"},now,token).error,"blocked");
  assert.equal(transitionPa(first.state,{action:"begin",device:other,token},now,token).error,"stale");
  const playing=transitionPa(first.state,{action:"begin",device:terminal,token},now,token).state;
  const done=transitionPa(playing,{action:"ack",device:terminal,token,outcome:"visual-only"},now,token).state;
  assert.equal(done.history.length,1);assert.equal(done.history[0].status,"visual-only");
  assert.equal(claim(done).claim,undefined);
  assert.equal(transitionPa(done,{action:"ack",device:terminal,token,outcome:"visual-only"},now,token).error,"stale");
  assert.doesNotMatch(JSON.stringify(paSnapshot(first.state,2,now)),new RegExp(token));
});
test("expiry, pause and interrupted playback require explicit human reconciliation",()=>{
  const held=claim(arm()).state;
  const expired=normalizePaState(held,now+leaseMs);
  assert.equal(expired.armed,false);assert.equal(paUnresolved(expired.history).length,1);
  assert.equal(transitionPa(expired,{action:"arm",voice:"en",mode:"visual"},now+leaseMs,token).error,"review");
  const resolved=transitionPa(expired,{action:"resolve",key:held.lease.row.key,retry:true},now+leaseMs,token).state;
  assert.deepEqual(resolved.history.map(x=>x.status),["interrupted","retry-approved"]);
  const armed=transitionPa(resolved,{action:"arm",voice:"en",mode:"visual"},now+leaseMs,token).state;
  assert.equal(transitionPa(armed,{action:"claim",device:other},now+leaseMs,randomUUID()).claim.row.code,"DEMO-02");
  const paused=transitionPa(held,{action:"pause"},now,token).state;
  assert.equal(paUnresolved(paused.history).length,1);
  const confirmed=transitionPa(paused,{action:"resolve",key:held.lease.row.key,retry:false},now,token).state;
  assert.deepEqual(confirmed.history.map(x=>x.status),["interrupted","confirmed-by-operator"]);
});
test("natural speech requires a verified provider, one generation request, and explicit visual fallback",()=>{
  for(const voice of ["zh-Hans","both"]){
    assert.equal(transitionPa(initialPaState(),{action:"arm",voice,mode:"natural"},now,token).error,"blocked");
    assert.equal(claim(arm("visual",voice)).claim.row.code,"DEMO-02");
    assert.equal(claim({...arm("visual",voice),mode:"natural"}).error,"blocked");
  }
  let s=claim(arm("natural","en")).state;
  assert.equal(transitionPa(s,{action:"begin",device:terminal,token},now,token).error,"blocked");
  assert.equal(transitionPa(s,{action:"audio",device:terminal,token,locale:"zh-Hans"},now,token).error,"blocked");
  const first=transitionPa(s,{action:"audio",device:terminal,token,locale:"en"},now,token);
  assert.equal(first.audio.locale,"en");s=first.state;
  assert.equal(transitionPa(s,{action:"audio",device:terminal,token,locale:"en"},now,token).error,"blocked");
  assert.equal(transitionPa(s,{action:"begin",device:terminal,token},now,token).state.lease.stage,"playing");
  assert.equal(parsePaAction({action:"audio",device:terminal,token,locale:"fr"}),null);
});
test("native SQL CAS isolates accounts and rejects concurrent claims",async()=>{
  const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY);INSERT INTO wpu_accounts VALUES('a'),('b');");
  db.exec(readFileSync(new URL("../database/wpu-court-pa-pilot-v1.sql",import.meta.url),"utf8"));
  const context=Symbol.for("__cloudflare-context__");
  globalThis[context]={env:{WPU_DB:{prepare:sql=>({bind:(...params)=>({all:async()=>({results:db.prepare(sql).all(...params)})})})}}};
  try{
    assert.equal(await paPilotAvailable(),true);
    const initial=await readPaPilot("a");assert.equal(initial.revision,0);
    const armed=await actOnPaPilot("a",0,{action:"arm",voice:"en",mode:"visual"});
    assert.equal(armed.snapshot.armed,true);
    const results=await Promise.all([actOnPaPilot("a",armed.snapshot.revision,{action:"claim",device:terminal}),actOnPaPilot("a",armed.snapshot.revision,{action:"claim",device:other})]);
    assert.equal(results.filter(r=>r.claim).length,1);
    assert.equal(results.filter(r=>r.error==="stale").length,1);
    assert.equal((await readPaPilot("b")).revision,0);
    assert.equal(db.prepare("SELECT count(*) AS n FROM wpu_court_pa_pilot").get().n,1);
  }finally{delete globalThis[context];db.close();}
});
test("provider mapping is fictional-only, uses natural voices, and rejects external URLs or invalid audio",async()=>{
  const row=claim(arm()).claim.row;
  assert.match(voiceInput("en",row).text,/Demo zero two.*court two/);
  assert.throws(()=>voiceInput("zh-Hans",row));
  assert.throws(()=>voiceInput("en",{...row,code:"REAL-01"}));
  assert.equal(voiceModel("zh-Hans"),null);
  const ctx=Symbol.for("__cloudflare-context__"),bytes=new Uint8Array(200);bytes.set([0x49,0x44,0x33]);
  try{
    globalThis[ctx]={env:{WPU_REHEARSAL_RATE:{limit:async()=>({success:true})},WPU_REHEARSAL_AI:{run:async(model)=>model===voiceModel("en")?new ReadableStream({start(c){c.enqueue(bytes);c.close();}}):{audio:Buffer.from(bytes).toString("base64")}}}};
    assert.deepEqual(await naturalPilotVoice("a",row,"en"),bytes);
    assert.equal(await naturalPilotVoice("a",row,"zh-Hans"),null);
    globalThis[ctx].env.WPU_REHEARSAL_AI.run=async()=>({audio:"https://outside.example/audio"});
    assert.equal(await naturalPilotVoice("a",row,"en"),null);
    globalThis[ctx].env.WPU_REHEARSAL_RATE.limit=async()=>({success:false});
    assert.equal(await naturalPilotVoice("a",row,"en"),null);
  }finally{delete globalThis[ctx];}
});
