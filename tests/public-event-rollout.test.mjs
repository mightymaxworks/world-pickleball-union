import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { calendar, editablePresentation, publicPresentation, publicCover, rolloutReady } from "../src/lib/public-events/service.ts";
import { coverFrom, dateKey, externalLink } from "../src/lib/public-events/model.ts";

test("calendar dates, external URLs and uploaded image types are validated",()=>{
  assert.equal(dateKey("2028-02-29"),"2028-02-29");
  assert.equal(dateKey("2027-02-29"),null);
  assert.equal(externalLink("https://club.example/register"),"https://club.example/register");
  for(const bad of ["javascript:alert(1)","//club.example","https://someone@club.example","http://club.example"]) assert.equal(externalLink(bad),null);
  assert.equal(coverFrom(Buffer.from("<svg onload='alert(1)'></svg>")),null);
  assert.equal(coverFrom(Buffer.alloc(700001)),null);
});
test("calendar, artwork and officiating keep private and public data separate",async()=>{
  const db=new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY,status TEXT);
  CREATE TABLE wpu_organisations(id TEXT PRIMARY KEY,status TEXT);
  CREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY,organisation_id TEXT,slug TEXT,published_json TEXT,published_revision INTEGER);
  CREATE TABLE wpu_studio_event_archives(event_id TEXT); CREATE TABLE wpu_event_registration(event_id TEXT,closes_at INTEGER,paused INTEGER);
  CREATE TABLE wpu_role_assignments(account_id TEXT,scope_type TEXT,scope_id TEXT,role TEXT,revoked_at TEXT);
  CREATE TABLE wpu_auth_emails(account_id TEXT,verified_at TEXT);
  INSERT INTO wpu_accounts VALUES('organiser','active'),('visitor','active');
  INSERT INTO wpu_organisations VALUES('org','verified');
  INSERT INTO wpu_role_assignments VALUES('organiser','organisation','org','organiser',NULL);
  INSERT INTO wpu_auth_emails VALUES('organiser','verified');
  INSERT INTO wpu_studio_events VALUES('wpu','org','wpu','{"programme":{"title":"Open Cup","date":"2099-03-05","venue":"City","divisions":[{}]}}',1),('hidden','org','hidden',NULL,NULL);
  INSERT INTO wpu_event_registration VALUES('wpu',unixepoch()+500,0);`);
  db.exec(readFileSync(new URL("../database/wpu-public-tournament-rollout-v1.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../database/wpu-community-cover-v1.sql",import.meta.url),"utf8"));
  const key=Symbol.for("__cloudflare-context__");
  const previous=globalThis[key];
  globalThis[key]={env:{WPU_DB:{prepare(sql){return {bind(...args){return {async all(){return {results:db.prepare(sql).all(...args)};}};}};}}}};
  try {
    assert.equal(await rolloutReady(),true);
    db.exec(`INSERT INTO wpu_community_listings(id,owner,title,event_date,venue,event_type,website,registration_open,state)
      VALUES('external','visitor','City Social','2099-03-06','City','social','https://club.example/play',1,'pending');
      INSERT INTO wpu_public_event_presentation(event_id,actor,draft_cover,draft_source,draft_recruit)
      VALUES('wpu','organiser','private-image','illustration',1);`);
    const period=()=>calendar("2099-03-01","2099-03-31");
    assert.deepEqual((await period()).map(x=>[x.id,x.open]),[["wpu",true]]);
    assert.equal((await publicPresentation("wpu")).public_recruit,0);
    assert.equal(await publicCover("wpu"),null);
    assert.equal(await editablePresentation("visitor","wpu",true),undefined);
    assert.equal((await editablePresentation("organiser","wpu",true)).cover,"private-image");
    db.exec(`UPDATE wpu_community_listings SET state='approved';
      UPDATE wpu_public_event_presentation SET public_cover=draft_cover,public_source=draft_source,public_recruit=draft_recruit;
      INSERT INTO wpu_official_applications(account_id,pathway,requested_role,experience) VALUES('visitor','new','score-reporter','');
      INSERT INTO wpu_official_event_interest(event_id,account_id) VALUES('wpu','visitor');`);
    assert.deepEqual((await period()).map(x=>[x.source,x.link]),[["wpu","/events/wpu"],["community","https://club.example/play"]]);
    assert.equal((await publicPresentation("wpu")).public_recruit,1);
    assert.equal(await publicCover("wpu"),"private-image");
    assert.equal(db.prepare("SELECT credential FROM wpu_official_applications").get().credential,null);
    assert.throws(()=>db.exec("UPDATE wpu_official_applications SET state='approved'"));
    db.exec(`UPDATE wpu_community_listings SET state='cancelled';
      INSERT INTO wpu_studio_event_archives VALUES('wpu');`);
    assert.deepEqual(await period(),[]);
    assert.equal(await publicCover("wpu"),null);
  } finally { globalThis[key]=previous;db.close(); }
});
