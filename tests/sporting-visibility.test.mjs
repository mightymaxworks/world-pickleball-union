import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {avatarChoicePath} from "../src/lib/passport/appearance-choice.ts";
import {ownSportingVisibility,setSportingVisibility,publicSportingProfile,publicSportingPhoto,completeMissingBirthDate} from "../src/lib/passport/sporting-visibility.ts";
import {savePlayerPhoto} from "../src/lib/passport/appearance-service.ts";
import {cleanPlayerJpeg} from "../src/lib/passport/photo-format.ts";
test("sporting privacy: no backfill, explicit owner scope, allowlist, age and image revocation",async t=>{
 const db=new DatabaseSync(":memory:");
 const binding=Symbol.for("__cloudflare-context__");
 globalThis[binding]={env:{WPU_DB:{prepare:q=>({bind:(...args)=>({all:async()=>({results:db.prepare(q).all(...args)})})}),
 batch:async statements=>{db.exec("BEGIN");try{for(const s of statements)await s.all();db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}}}}};
 t.after(()=>{delete globalThis[binding];db.close();});
 for(const name of ["identity-foundation-v1","passwordless-auth-v1","player-appearance-v1","player-appearance-v2"])
   db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8"));
 for(const [id,dob,verified,active] of [["adult","1990-01-01",true,true],["minor","2020-01-01",true,true],["unknown",null,true,true],["invalid","1990-02-31",true,true],["unverified","1990-01-01",false,true],["closed","1990-01-01",true,false],["other","1990-01-01",true,true]]){
   db.prepare("INSERT INTO wpu_persons(id,display_name,country_code,birth_date) VALUES(?,?,?,?)").run(id,"Player "+id,"SG",dob);
   db.prepare("INSERT INTO wpu_accounts(id,person_id,auth_subject,status) VALUES(?,?,?,?)").run("a-"+id,id,id,active?"active":"closed");
   db.prepare("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,?)").run("a-"+id,id+"@private.test",verified?"2026-01-01":null);
   db.prepare("INSERT INTO wpu_player_profiles(person_id,public_player_code,visibility) VALUES(?,?,'public')").run(id,"private-code-"+id);
 }
 assert.equal((await ownSportingVisibility("a-adult")).available,false);
 db.exec(readFileSync(new URL("../database/wpu-sporting-visibility-v1.sql",import.meta.url),"utf8"));
 assert.equal(db.prepare("SELECT count(*) n FROM wpu_sporting_visibility").get().n,0);
 assert.deepEqual(await ownSportingVisibility("a-adult"),{available:true,eligible:true,public:false,photoEligible:false,photoPublic:false});
 for(const id of ["minor","unknown","invalid","unverified","closed","nonexistent"])assert.equal(await setSportingVisibility("a-"+id,{public:true}),undefined,id);
 db.prepare("INSERT INTO wpu_player_appearance_v2(person_id,avatar_choice) VALUES('adult',12)").run();
 let status=await setSportingVisibility("a-adult",{public:true});
 assert.equal(status.public,true);
 const key=status.url.split("/").at(-1);
 assert.deepEqual(await publicSportingProfile(key),{name:"Player adult",avatar:"/player-avatars/waypoint-12.webp"});
 assert.equal(await publicSportingPhoto(key),undefined);
 assert.equal((await ownSportingVisibility("a-other")).public,false);
 assert.equal(await publicSportingProfile("private-code-adult"),undefined);
 const version=randomUUID();
 db.prepare("UPDATE wpu_player_appearance_v2 SET avatar_choice=NULL,photo_version=?,photo_jpeg='/9j/2Q==' WHERE person_id='adult'").run(version);
 assert.equal(await setSportingVisibility("a-adult",{public:true,photoVersion:randomUUID()}),undefined);
 status=await setSportingVisibility("a-adult",{public:true,photoVersion:version});
 assert.equal(status.photoPublic,true);assert.ok(status.url.endsWith(key));
 assert.deepEqual([...await publicSportingPhoto(key)],[255,216,255,217]);
 assert.deepEqual(Object.keys(await publicSportingProfile(key)).sort(),["avatar","name","photo"]);
 db.prepare("UPDATE wpu_player_appearance_v2 SET photo_version=? WHERE person_id='adult'").run(randomUUID());
 assert.equal(await publicSportingPhoto(key),undefined);
 assert.equal((await publicSportingProfile(key)).photo,undefined);
 assert.equal((await publicSportingProfile(key)).avatar,avatarChoicePath(null,"private-code-adult"),"Automatic avatar matches Passport without exposing its code");
 assert.equal((await ownSportingVisibility("a-adult")).photoPublic,false);
 await setSportingVisibility("a-adult",{public:false});
 assert.equal(await publicSportingProfile(key),undefined);
 assert.equal(await publicSportingPhoto(key),undefined);
 assert.equal(db.prepare("SELECT visibility FROM wpu_player_profiles WHERE person_id='adult'").get().visibility,"public","Organiser discoverability is separate");
 status=await setSportingVisibility("a-adult",{public:true});
 assert.notEqual(status.url,"/players/"+key,"Old link cannot be reused");
 const newKey=status.url.split("/").at(-1);
 // Existing missing date: only a verified owner can fill it, and cannot
 // overwrite known dates or publish minors.
 assert.equal((await ownSportingVisibility("a-unknown")).needsBirthDate,true);
 assert.equal(await completeMissingBirthDate("a-unknown","2020-01-01"),undefined);
 assert.equal(await completeMissingBirthDate("a-minor","1980-01-01"),undefined);
 assert.equal(await completeMissingBirthDate("a-unverified","1980-01-01"),undefined);
 assert.equal(db.prepare("SELECT birth_date FROM wpu_persons WHERE id='minor'").get().birth_date,"2020-01-01");
 assert.equal((await completeMissingBirthDate("a-unknown","1980-01-01")).public,true);
 assert.equal(await completeMissingBirthDate("a-unknown","1981-01-01"),undefined);
 assert.equal(db.prepare("SELECT birth_date FROM wpu_persons WHERE id='unknown'").get().birth_date,"1980-01-01");
 // New disclosed public upload default, explicit opt-out, replacement and
 // old-client request do not expose private or stale photos.
 const otherKey=randomUUID();
 db.prepare("INSERT INTO wpu_sporting_visibility(person_id,profile_public,public_key,source,notice_version) VALUES('other',1,?,'onboarding-default','sporting-profile-v1')").run(otherKey);
 assert.equal((await ownSportingVisibility("a-other")).photoDefault,true);
 const fixture=readFileSync(new URL("./fixtures/passport-photo-synthetic.jpg",import.meta.url));
 const shared=await savePlayerPhoto("a-other",fixture,{public:true,key:otherKey});
 assert.ok(shared?.photoVersion);
 assert.deepEqual(await publicSportingPhoto(otherKey),cleanPlayerJpeg(fixture));
 const replacement=await savePlayerPhoto("a-other",fixture,{public:false,key:otherKey});
 assert.notEqual(replacement.photoVersion,shared.photoVersion);
 assert.equal(await publicSportingPhoto(otherKey),undefined);
 assert.equal((await ownSportingVisibility("a-other")).photoDefault,undefined);
 await setSportingVisibility("a-other",{public:false});
 const again=await setSportingVisibility("a-other",{public:true});
 await savePlayerPhoto("a-other",fixture,{public:true,key:otherKey});
 assert.equal(await publicSportingPhoto(again.url.split("/").at(-1)),undefined,"revoked key cannot share replacement");
 await savePlayerPhoto("a-other",fixture,{public:true,key:again.url.split("/").at(-1)});
 assert.equal((await ownSportingVisibility("a-other")).photoPublic,true);
 await savePlayerPhoto("a-other",fixture); // Old client: no disclosed choice.
 assert.equal((await ownSportingVisibility("a-other")).photoPublic,false);
 db.prepare("UPDATE wpu_accounts SET status='suspended' WHERE id='a-adult'").run();
 assert.equal(await publicSportingProfile(newKey),undefined);
 assert.equal(await publicSportingPhoto(newKey),undefined);
});

test("disclosed new-account defaults are atomic and never applied to returning or legacy identities",async t=>{
 const {SPORTING_NOTICE,parseSignupVisibility,signupVisibilityStatements}=await import("../src/lib/passport/signup-visibility.ts");
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 for(const name of ["identity-foundation-v1","identity-invariants-v1","passwordless-auth-v1","passwordless-auth-v2","passwordless-auth-v3","player-appearance-v1","player-appearance-v2","sporting-visibility-v1"])
   db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8"));
 const now=new Date("2026-12-21T12:00:00Z");
 for(const birthDate of ["2020-01-01","2008-12-22","1990-02-31","1900-00-00","1980-1-01","",null])assert.equal(parseSignupVisibility({notice:SPORTING_NOTICE,birthDate,public:true},now),undefined);
 assert.equal(parseSignupVisibility({notice:"unknown",birthDate:"1990-01-01",public:true},now),undefined);
 assert.equal(parseSignupVisibility({notice:SPORTING_NOTICE,birthDate:"1990-01-01",public:"true"},now),undefined);
 assert.deepEqual(parseSignupVisibility({notice:SPORTING_NOTICE,birthDate:"2008-12-21",public:true},now),{birthDate:"2008-12-21",public:true});
 const choice=pub=>parseSignupVisibility({notice:SPORTING_NOTICE,birthDate:"1990-01-01",public:pub},now);
 function grant(id,email,visibility,returning=false){
   db.prepare("INSERT INTO wpu_auth_challenges(id,email_normalized,secret_hash,purpose,expires_at,delivered_at,attempt_count) VALUES(?,?,?,'signin','2099-01-01T00:00:00Z',datetime('now'),1)").run(id,email,"secret-"+id);
   db.exec("BEGIN");
   try{
     db.prepare(`INSERT INTO wpu_verified_signup_grants(challenge_id,email_normalized,person_id,account_id,player_code,display_name,country_code,consent_version,session_id,session_hash,session_expires_at,given_name,family_name,residence_locality,gender)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,email,"p-"+id,"a-"+id,"code-"+id,"Synthetic Player","SG",returning?"returning-login":"wpu-registration-v1","s-"+id,"session-"+id,"2099-01-01T00:00:00Z","Synthetic","Player","Singapore","male");
     if(visibility)for(const {sql,params} of signupVisibilityStatements("p-"+id,"a-"+id,randomUUID(),visibility))db.prepare(sql).run(...params);
     db.exec("COMMIT");
   } catch(e){db.exec("ROLLBACK");throw e;}
 }
 grant("new","new@example.test",choice(true));
 grant("private","private@example.test",choice(false));
 grant("legacy","legacy@example.test",undefined);
 const row=id=>db.prepare("SELECT profile_public,source,notice_version,public_key FROM wpu_sporting_visibility WHERE person_id=?").get("p-"+id);
 assert.equal(row("new").profile_public,1);assert.equal(row("new").source,"onboarding-default");assert.equal(row("new").notice_version,SPORTING_NOTICE);assert.ok(row("new").public_key);
 assert.equal(row("private").profile_public,0);assert.equal(row("private").source,"explicit");assert.equal(row("private").public_key,null);
 assert.equal(row("legacy"),undefined);
 assert.equal(db.prepare("SELECT visibility FROM wpu_player_profiles WHERE person_id='p-new'").get().visibility,"private","Organiser search is independent");
 grant("race","private@example.test",choice(true),true);
 assert.equal(row("race"),undefined);assert.equal(row("private").profile_public,0);
 db.exec("DROP TABLE wpu_sporting_visibility");
 assert.throws(()=>grant("rollback","rollback@example.test",choice(true)));
 assert.equal(db.prepare("SELECT count(*) n FROM wpu_persons WHERE id='p-rollback'").get().n,0);
 assert.equal(db.prepare("SELECT consumed_at FROM wpu_auth_challenges WHERE id='rollback'").get().consumed_at,null);
});
