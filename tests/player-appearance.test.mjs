import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {avatarChoicePath,avatarChoices} from "../src/lib/passport/appearance-choice.ts";
import {readPlayerAppearance,savePlayerAppearance} from "../src/lib/passport/appearance-service.ts";
import {parsePassportPatch} from "../src/lib/passport/profile.ts";

test("only approved illustrative choices or automatic; no arbitrary image URLs or account targeting",()=>{
  for(const choice of [...avatarChoices,null]){
    assert.deepEqual(parsePassportPatch({avatarChoice:choice},()=>true),{kind:"appearance",avatarChoice:choice});
    assert.match(avatarChoicePath(choice,"test-passport"),/^\/player-avatars\/waypoint-[1-4]\.webp$/);
  }
  for(const body of [{avatarChoice:0},{avatarChoice:5},{avatarChoice:"1"},{avatarChoice:"https://example.org/photo.jpg"},{avatarChoice:2,personId:"other"},{avatarChoice:1,organiserDiscovery:true}]){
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
