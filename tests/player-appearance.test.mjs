import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {avatarChoicePath,avatarChoices} from "../src/lib/passport/appearance-choice.ts";
import {readPlayerAppearance,savePlayerAppearance,readPlayerPhoto,savePlayerPhoto} from "../src/lib/passport/appearance-service.ts";
import {cleanPlayerJpeg,PLAYER_PHOTO_MAX_BYTES} from "../src/lib/passport/photo-format.ts";
import {parsePassportPatch} from "../src/lib/passport/profile.ts";

test("only approved illustrative choices or automatic; no arbitrary image URLs or account targeting",()=>{
  for(const choice of [...avatarChoices,null]){
    assert.deepEqual(parsePassportPatch({avatarChoice:choice},()=>true),{kind:"appearance",avatarChoice:choice});
    assert.match(avatarChoicePath(choice,"test-passport"),/^\/player-avatars\/waypoint-(?:[1-9]|1[0-2])\.webp$/);
  }
  for(const body of [{avatarChoice:0},{avatarChoice:13},{avatarChoice:"1"},{avatarChoice:"https://example.org/photo.jpg"},{avatarChoice:2,personId:"other"},{avatarChoice:1,organiserDiscovery:true}]){
    assert.equal(parsePassportPatch(body,()=>true).kind,"invalid");
  }
  assert.equal(avatarChoicePath(null,"stable-id"),avatarChoicePath(null,"stable-id"));
});

test("authenticated account-scoped appearance writes are persistent and isolated; existing profile rows remain unchanged",async()=>{
  const db=new DatabaseSync(":memory:");
  const context=Symbol.for("__cloudflare-context__");
  const original=globalThis[context];
  try{
    db.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE wpu_player_profiles(person_id TEXT PRIMARY KEY,visibility TEXT NOT NULL);
      CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY,person_id TEXT NOT NULL,status TEXT NOT NULL);
      CREATE TABLE wpu_auth_emails(account_id TEXT NOT NULL,verified_at TEXT);
      INSERT INTO wpu_player_profiles VALUES ('one','private'),('two','public'),('three','private');
      INSERT INTO wpu_accounts VALUES ('account-one','one','active'),('account-two','two','active'),('account-three','three','suspended'),('unverified','three','active');
      INSERT INTO wpu_auth_emails VALUES ('account-one','2026-12-19'),('account-two','2026-12-19'),('account-three','2026-12-19'),('unverified',NULL);
    `);
    const migration=readFileSync(new URL("../database/wpu-player-appearance-v1.sql",import.meta.url),"utf8");
    db.exec(migration);db.exec(migration);
    globalThis[context]={env:{WPU_DB:{prepare(sql){return {bind(...params){return {async all(){return {results:db.prepare(sql).all(...params)}}}}}}}}};
    assert.deepEqual(await readPlayerAppearance("account-one"),{avatarChoice:null});
    assert.deepEqual(await savePlayerAppearance("account-one",3),{avatarChoice:3});
    assert.deepEqual(await readPlayerAppearance("account-one"),{avatarChoice:3});
    assert.deepEqual(await readPlayerAppearance("account-two"),{avatarChoice:null});
    assert.deepEqual(await savePlayerAppearance("account-two",4),{avatarChoice:4});
    assert.equal(await savePlayerAppearance("account-three",2),undefined);
    assert.equal(await savePlayerAppearance("unverified",2),undefined);
    assert.equal(await savePlayerAppearance("unknown",2),undefined);
    assert.equal(await savePlayerAppearance("account-one",9),undefined);
    assert.deepEqual(await savePlayerAppearance("account-one",null),{avatarChoice:null});
    assert.deepEqual(await readPlayerAppearance("account-two"),{avatarChoice:4});
    assert.deepEqual(Object.fromEntries(db.prepare("SELECT person_id,visibility FROM wpu_player_profiles").all().map(r=>[r.person_id,r.visibility])),{one:"private",two:"public",three:"private"});
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wpu_player_appearance").get().n,2);
    assert.throws(()=>db.exec("UPDATE wpu_player_appearance SET avatar_choice=5"));
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
  }finally{
    if(original===undefined)delete globalThis[context];else globalThis[context]=original;
    db.close();
  }
});

test("12 choices and an uploaded photo preserve legacy preference, scope to verified account, replace and remove without sporting or privacy changes",async()=>{
  const db=new DatabaseSync(":memory:");
  const context=Symbol.for("__cloudflare-context__"),original=globalThis[context];
  try{
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE wpu_player_profiles(person_id TEXT PRIMARY KEY,visibility TEXT NOT NULL);
      CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY,person_id TEXT NOT NULL,status TEXT NOT NULL);
      CREATE TABLE wpu_auth_emails(account_id TEXT NOT NULL,verified_at TEXT);
      INSERT INTO wpu_player_profiles VALUES ('one','private'),('two','public'),('three','private');
      INSERT INTO wpu_accounts VALUES ('account-one','one','active'),('account-two','two','active'),('account-three','three','suspended'),('unverified','three','active');
      INSERT INTO wpu_auth_emails VALUES ('account-one','2026-12-19'),('account-two','2026-12-19'),('account-three','2026-12-19'),('unverified',NULL);
      CREATE TABLE sport_records(id TEXT PRIMARY KEY,result TEXT);INSERT INTO sport_records VALUES('protected','unchanged');`);
    for(const version of [1,2]){
      const ddl=readFileSync(new URL("../database/wpu-player-appearance-v"+version+".sql",import.meta.url),"utf8");
      db.exec(ddl);db.exec(ddl);
    }
    db.exec("INSERT INTO wpu_player_appearance(person_id,avatar_choice) VALUES ('one',3),('two',4)");
    globalThis[context]={env:{WPU_DB:{prepare(sql){return {bind(...params){return {async all(){return {results:db.prepare(sql).all(...params)}}}}}}}}};
    assert.deepEqual(await readPlayerAppearance("account-one"),{avatarChoice:3,customImages:true});
    assert.deepEqual(await readPlayerAppearance("account-two"),{avatarChoice:4,customImages:true});
    for(const choice of avatarChoices){
      assert.deepEqual(await savePlayerAppearance("account-one",choice),{avatarChoice:choice,customImages:true});
      assert.deepEqual(await readPlayerAppearance("account-one"),{avatarChoice:choice,customImages:true});
    }
    const fixture=readFileSync(new URL("./fixtures/passport-photo-synthetic.jpg",import.meta.url));
    const clean=cleanPlayerJpeg(fixture);assert.ok(clean);
    assert.equal(await savePlayerPhoto("unverified",fixture),undefined);
    assert.equal(await savePlayerPhoto("account-three",fixture),undefined);
    assert.equal(await savePlayerPhoto("account-one",Buffer.from("not an image")),undefined);
    const saved=await savePlayerPhoto("account-one",fixture);
    assert.ok(saved.photoVersion);assert.deepEqual(saved,{avatarChoice:null,customImages:true,photoVersion:saved.photoVersion});
    assert.deepEqual(await readPlayerAppearance("account-one"),saved);
    assert.deepEqual(await readPlayerPhoto("account-one",saved.photoVersion),clean);
    assert.equal(await readPlayerPhoto("account-two",saved.photoVersion),undefined);
    assert.equal(await readPlayerPhoto("account-three",saved.photoVersion),undefined);
    assert.equal(await readPlayerPhoto("unknown",saved.photoVersion),undefined);
    const next=await savePlayerPhoto("account-one",fixture);assert.notEqual(next.photoVersion,saved.photoVersion);
    assert.equal(await readPlayerPhoto("account-one",saved.photoVersion),undefined);
    assert.deepEqual(await savePlayerAppearance("account-one",12),{avatarChoice:12,customImages:true});
    assert.equal(await readPlayerPhoto("account-one",next.photoVersion),undefined);
    assert.equal(db.prepare("SELECT photo_jpeg FROM wpu_player_appearance_v2 WHERE person_id='one'").get().photo_jpeg,null);
    assert.deepEqual(await savePlayerAppearance("account-one",null),{avatarChoice:null,customImages:true});
    assert.deepEqual(await readPlayerAppearance("account-two"),{avatarChoice:4,customImages:true});
    assert.equal(db.prepare("SELECT avatar_choice FROM wpu_player_appearance WHERE person_id='one'").get().avatar_choice,3);
    assert.equal(db.prepare("SELECT result FROM sport_records").get().result,"unchanged");
    assert.deepEqual(Object.fromEntries(db.prepare("SELECT person_id,visibility FROM wpu_player_profiles").all().map(r=>[r.person_id,r.visibility])),{one:"private",two:"public",three:"private"});
    assert.throws(()=>db.exec("UPDATE wpu_player_appearance_v2 SET avatar_choice=13"));
    assert.throws(()=>db.exec("UPDATE wpu_player_appearance_v2 SET avatar_choice=1.5"));
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
  }finally{if(original===undefined)delete globalThis[context];else globalThis[context]=original;db.close();}
});

test("bounded server JPEG validation strips all embedded metadata and rejects unsafe representations",()=>{
  const fixture=readFileSync(new URL("./fixtures/passport-photo-synthetic.jpg",import.meta.url));
  const clean=cleanPlayerJpeg(fixture);assert.ok(clean);
  const privateData=Buffer.from("EXIF private GPS marker");
  const length=privateData.length+2;
  const withExif=Buffer.concat([fixture.subarray(0,2),Buffer.from([0xff,0xe1,length>>8,length&255]),privateData,fixture.subarray(2)]);
  assert.deepEqual(cleanPlayerJpeg(withExif),clean);
  assert.deepEqual(cleanPlayerJpeg(clean),clean);
  assert.equal(cleanPlayerJpeg(Buffer.concat([fixture,Buffer.from("<script>")])) ,null);
  assert.equal(cleanPlayerJpeg(fixture.subarray(0,fixture.length-1)),null);
  assert.equal(cleanPlayerJpeg(new Uint8Array(PLAYER_PHOTO_MAX_BYTES+1)),null);
  assert.equal(cleanPlayerJpeg(Buffer.from("<svg onload=alert(1)>")),null);
  const wrongSize=Buffer.from(fixture);const sof=wrongSize.indexOf(Buffer.from([0xff,0xc0]));assert.ok(sof>0);wrongSize[sof+5]=0;assert.equal(cleanPlayerJpeg(wrongSize),null);
});
