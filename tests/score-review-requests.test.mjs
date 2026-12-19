import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {knockoutMatches} from "../src/lib/tournaments/live-pools.ts";
import {readScoreReviewRequests,submitScoreReviewRequest} from "../src/lib/tournaments/score-review-requests.ts";
const score=(a,b)=>({kind:"score",a,b});
test("durable score review is scoped, idempotent, revision guarded and leaves sporting and public records unchanged",async()=>{
  const db=new DatabaseSync(":memory:"),key=Symbol.for("__cloudflare-context__"),old=globalThis[key];
  try{
    db.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY,status TEXT);
      CREATE TABLE wpu_auth_emails(account_id TEXT,verified_at TEXT);
      CREATE TABLE wpu_organisations(id TEXT PRIMARY KEY,status TEXT);
      CREATE TABLE wpu_role_assignments(account_id TEXT,scope_type TEXT,scope_id TEXT,role TEXT,revoked_at TEXT);
      CREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY,organisation_id TEXT,published_json TEXT);
      CREATE TABLE wpu_tournament_runs(event_id TEXT,division_id TEXT,revision INTEGER,public_revision INTEGER,state_json TEXT,public_json TEXT,PRIMARY KEY(event_id,division_id));
      INSERT INTO wpu_accounts VALUES ('host','active'),('other','active'),('revoked','active');
      INSERT INTO wpu_auth_emails VALUES ('host','2026-12-19'),('other','2026-12-19'),('revoked','2026-12-19');
      INSERT INTO wpu_organisations VALUES ('org','verified'),('other-org','verified');
      INSERT INTO wpu_role_assignments VALUES ('host','organisation','org','organiser',NULL),('other','organisation','other-org','organiser',NULL),('revoked','organisation','org','organiser','2026-12-19');
      INSERT INTO wpu_studio_events VALUES ('event','org','{}');
    `);
    const state={pairs:Array.from({length:4},(_,i)=>({id:"p"+i,label:"Fictional "+i})),checkedIn:[],
      standaloneKnockout:{seats:["a","b","c","d"],entries:{a:0,b:1,c:2,d:3}},matches:[]};
    state.matches=knockoutMatches(state);
    state.matches[0].outcome=score(11,5);state.matches[1].outcome=score(11,5);
    state.matches=knockoutMatches(state);
    state.matches.at(-1).outcome=score(11,3);
    state.matches.at(-1).startedAt="2026-12-19T10:00:00Z";
    db.prepare("INSERT INTO wpu_tournament_runs VALUES ('event','division',5,4,?,?)").run(JSON.stringify(state),'{"verified":true}');
    const before=db.prepare("SELECT * FROM wpu_tournament_runs").all();
    globalThis[key]={env:{WPU_DB:{prepare(sql){return {bind(...args){return {async all(){return {results:db.prepare(sql).all(...args)}}}}}}}}};
    assert.equal(await readScoreReviewRequests("host","event","division"),undefined);
    const migration=readFileSync(new URL("../database/wpu-score-review-requests-v1.sql",import.meta.url),"utf8");
    db.exec(migration);db.exec(migration);
    const command={match:state.matches[0].id,outcome:score(5,11),reason:"Original scorecard"};
    const send=(account="host",patch={},revision=5)=>submitScoreReviewRequest(account,"event","division",revision,4,state,{...command,...patch});
    assert.equal((await send("other")).ok,false);
    assert.equal((await send("revoked")).ok,false);
    assert.equal((await send("host",{},4)).ok,false);
    assert.equal((await send("host",{reason:""})).ok,false);
    assert.equal((await send("host",{outcome:score(11,7)})).ok,false);
    assert.equal((await send("host",{outcome:score(5,4)})).ok,false);
    assert.equal((await send()).ok,true);
    assert.equal((await send()).ok,true);
    const [receipt,...rest]=await readScoreReviewRequests("host","event","division");
    assert.equal(rest.length,0);
    assert.equal(receipt.reason,"Original scorecard");
    assert.deepEqual(receipt.previous,score(11,5));
    assert.deepEqual(receipt.proposed,score(5,11));
    assert.deepEqual(receipt.affected,[state.matches.at(-1).id]);
    assert.deepEqual(await readScoreReviewRequests("other","event","division"),[]);
    assert.deepEqual(db.prepare("SELECT * FROM wpu_tournament_runs").all(),before);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
  }finally{if(old===undefined)delete globalThis[key];else globalThis[key]=old;db.close();}
});
