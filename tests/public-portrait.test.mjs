import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {ownPortraitConsent,setPortraitConsent,publishedPortraits,readPublicPortrait} from "../src/lib/passport/public-portrait-service.ts";
import {setSportingVisibility} from "../src/lib/passport/sporting-visibility.ts";
import {playerAvatar} from "../src/lib/tournaments/player-avatar.ts";
const schemas=["identity-foundation-v1","identity-invariants-v1","passwordless-auth-v1","passwordless-auth-v2","passwordless-auth-v3","player-appearance-v1","player-appearance-v2","organisation-foundation-v2","event-studio-v1","event-entries-v1","tournament-run-v1"];
const sql=n=>readFileSync(new URL("../database/wpu-"+n+".sql",import.meta.url),"utf8");
const migration=sql("public-portrait-v1");
const bytes=Buffer.from([255,216,255,217]);
test("public portraits: exact identities, explicit current-photo adult consent, no historical backfill, revocation and visibility",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec("PRAGMA foreign_keys=ON");
 for(const n of schemas)db.exec(sql(n));
 const q=(s,...p)=>db.prepare(s).all(...p), run=(s,...p)=>db.prepare(s).run(...p);
 globalThis[Symbol.for("__cloudflare-context__")]={env:{WPU_DB:{prepare:s=>({bind:(...p)=>({all:async()=>({results:q(s,...p)})})})}}};
 const player=(id,birth,verified=true,status="active",name="Same Name")=>{
   run("INSERT INTO wpu_persons(id,display_name,birth_date) VALUES(?,?,?)",id,name,birth);
   run("INSERT INTO wpu_accounts(id,person_id,auth_subject,status) VALUES(?,?,?,?)",id,id,"subject-"+id,status);
   run("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,?)",id,id+"@example.test",verified?"2025-01-01":null);
   run("INSERT INTO wpu_player_profiles(person_id,public_player_code) VALUES(?,?)",id,"code-"+id);
   const version=randomUUID();
   run("INSERT INTO wpu_player_appearance_v2(person_id,photo_jpeg,photo_version) VALUES(?,?,?)",id,bytes.toString("base64"),version);
   return version;
 };
 const a=player("a","1990-01-01"),b=player("b","1989-01-01"),minor=player("minor","2020-01-01"),unknown=player("unknown",null),unverified=player("unverified","1990-01-01",false),suspended=player("suspended","1990-01-01",true,"suspended");
 run("INSERT INTO wpu_organisations(id,name,status) VALUES('org','Test','verified')");
 run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,published_json,published_revision,published_at,actor_account_id) VALUES('event','org','isolated','{}','{}',1,'2026-01-01','a')");
 for(const d of ["old","new","foreign"]){
   run("INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone,paused) VALUES('event',?,?,'singles',8,1,0,'USD','','','{}','2026-01-01','Venue','UTC',1)",d,d);
   run("INSERT INTO wpu_event_entries(id,event_id,division_id,lead_id,status,reserved,created_at) VALUES(?,'event',?,'a','confirmed',1,1)",d+"-a",d);
   run("INSERT INTO wpu_event_entries(id,event_id,division_id,lead_id,status,reserved,created_at) VALUES(?,'event',?,'b','confirmed',1,1)",d+"-b",d);
 }
 const state=d=>JSON.stringify({pairs:[{id:d+"-a",label:"Same Name"},{id:d+"-b",label:"Same Name"}]});
 const result=JSON.stringify({pairs:["Same Name","Same Name"]});
 const create=(d,published=false)=>run("INSERT INTO wpu_tournament_runs(event_id,division_id,revision,state_json,public_json,public_revision,actor_account_id,action,detail_json) VALUES('event',?,1,?,?,?,'a',?,'{}')",d,state(d),published?result:null,published?1:null,published?"publish":"lock");
 create("old",true);
 const protectedBefore=JSON.stringify(q("SELECT * FROM wpu_tournament_runs WHERE division_id='old'"));
 assert.deepEqual(await ownPortraitConsent("a"),{available:false,eligible:false,enabled:false});
 db.exec(migration);db.exec(migration);
 assert.equal(JSON.stringify(q("SELECT * FROM wpu_tournament_runs WHERE division_id='old'")),protectedBefore);
 assert.equal(q("SELECT * FROM wpu_verified_entrant_portrait_slots").length,0);
 assert.deepEqual(await ownPortraitConsent("a"),{available:true,eligible:true,enabled:false});
 for(const [id,version] of [["minor",minor],["unknown",unknown],["unverified",unverified],["suspended",suspended],["a",b],["a",randomUUID()]]){
   assert.equal(await setPortraitConsent(id,true,version),undefined,id);
 }
 assert.equal((await setPortraitConsent("a",true,a)).enabled,true);
 let token=q("SELECT public_token FROM wpu_public_portrait_consent WHERE person_id='a'")[0].public_token;
 assert.equal((await setPortraitConsent("a",true,a)).enabled,true);
 assert.equal(q("SELECT public_token FROM wpu_public_portrait_consent WHERE person_id='a'")[0].public_token,token);
 assert.equal(await readPublicPortrait(token),undefined);
 assert.deepEqual(await publishedPortraits("isolated","old",1,["Same Name","Same Name"]),{});
 create("new");
 run("UPDATE wpu_tournament_runs SET revision=2,public_revision=2,public_json=?,action='publish' WHERE division_id='new'",result);
 const identities=await publishedPortraits("isolated","new",2,["Same Name","Same Name"]);
 assert.deepEqual(identities,{0:[{name:"Same Name",photo:"/api/public/player-portrait/"+token}]});
 assert.equal(playerAvatar(identities[0][0]),"/api/public/player-portrait/"+token);
 assert.notEqual(playerAvatar({name:"X",photo:"/api/passport/photo"}),"/api/passport/photo");
 assert.deepEqual(Buffer.from(await readPublicPortrait(token)),bytes);
 assert.deepEqual(await publishedPortraits("isolated","new",2,["Different","Same Name"]),{});
 // A private correction does not rewrite the public identity snapshot.
 run("UPDATE wpu_tournament_runs SET revision=3,state_json=?,action='correct' WHERE division_id='new'",JSON.stringify({pairs:[{id:"new-b",label:"Same Name"},{id:"new-a",label:"Same Name"}]}));
 assert.deepEqual(await publishedPortraits("isolated","new",2,["Same Name","Same Name"]),identities);
 run("UPDATE wpu_tournament_runs SET revision=4,public_revision=4,action='publish' WHERE division_id='new'");
 assert.deepEqual(await publishedPortraits("isolated","new",4,["Same Name","Same Name"]),{1:identities[0]});
 assert.deepEqual(await publishedPortraits("isolated","new",2,["Same Name","Same Name"]),{});
 // Wrong division and external entries never project a portrait.
 create("foreign");
 run("UPDATE wpu_tournament_runs SET revision=2,state_json=?,public_json=?,public_revision=2,action='publish' WHERE division_id='foreign'",JSON.stringify({pairs:[{id:"new-a",label:"Same Name"},{id:"foreign-b",label:"Same Name",externalPlayers:["fake"]}]}),result);
 assert.deepEqual(await publishedPortraits("isolated","foreign",2,["Same Name","Same Name"]),{});
 assert.equal((await setPortraitConsent("a",false)).enabled,false);
 assert.equal(await readPublicPortrait(token),undefined);
 assert.deepEqual(await publishedPortraits("isolated","new",4,["Same Name","Same Name"]),{});
 await setPortraitConsent("a",true,a);
 let rotated=q("SELECT public_token FROM wpu_public_portrait_consent WHERE person_id='a'")[0].public_token;
 assert.notEqual(rotated,token);
 assert.equal(await readPublicPortrait(token),undefined);
 const replacement=randomUUID();
 run("UPDATE wpu_player_appearance_v2 SET photo_version=? WHERE person_id='a'",replacement);
 assert.equal(await readPublicPortrait(rotated),undefined);
 assert.equal((await ownPortraitConsent("a")).enabled,false);
 assert.equal(await setPortraitConsent("a",true,a),undefined);
 await setPortraitConsent("a",true,replacement);
 let newToken=q("SELECT public_token FROM wpu_public_portrait_consent WHERE person_id='a'")[0].public_token;
 assert.notEqual(newToken,rotated);
 assert.deepEqual(Buffer.from(await readPublicPortrait(newToken)),bytes);
 // A public selected avatar appears for the exact linked seat, even with
 // duplicate display names. No event record or result photo consent is edited.
 db.exec(sql("sporting-visibility-v1"));
 run("UPDATE wpu_player_appearance_v2 SET photo_jpeg=NULL,photo_version=NULL,avatar_choice=12 WHERE person_id='b'");
 const eventBefore=q("SELECT * FROM wpu_tournament_runs");
 await setSportingVisibility("b",{public:true});
 assert.deepEqual(await publishedPortraits("isolated","new",4,["Same Name","Same Name"]),{0:[{name:"Same Name",avatar:"/player-avatars/waypoint-12.webp"}],1:[{name:"Same Name",photo:"/api/public/player-portrait/"+newToken}]});
 const newVersion=randomUUID();
 run("UPDATE wpu_player_appearance_v2 SET photo_jpeg='/9j/2Q==',photo_version=?,avatar_choice=NULL WHERE person_id='b'",newVersion);
 const bProfile=await setSportingVisibility("b",{public:true,photoVersion:newVersion});
 const bPhoto="/api/public/sporting-profile/"+bProfile.url.split("/").at(-1)+"/photo";
 assert.deepEqual(await publishedPortraits("isolated","new",4,["Same Name","Same Name"]),{0:[{name:"Same Name",photo:bPhoto}],1:[{name:"Same Name",photo:"/api/public/player-portrait/"+newToken}]});
 assert.equal(playerAvatar({name:"Same Name",photo:bPhoto}),bPhoto);
 await setSportingVisibility("b",{public:false});
 assert.deepEqual(await publishedPortraits("isolated","new",4,["Same Name","Same Name"]),{1:[{name:"Same Name",photo:"/api/public/player-portrait/"+newToken}]});
 assert.deepEqual(q("SELECT * FROM wpu_tournament_runs"),eventBefore);
 run("UPDATE wpu_organisations SET status='suspended' WHERE id='org'");
 assert.equal(await readPublicPortrait(newToken),undefined);
 assert.deepEqual(await publishedPortraits("isolated","new",4,["Same Name","Same Name"]),{});
 assert.equal(JSON.stringify(q("SELECT * FROM wpu_tournament_runs WHERE division_id='old'")),protectedBefore);
 db.close();delete globalThis[Symbol.for("__cloudflare-context__")];
});

test("imported podium uses exact frozen Passport seats, never name matching or private revisions",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec("PRAGMA foreign_keys=ON");
 for(const n of [...schemas,"event-external-rosters-v1"])db.exec(sql(n));
 const q=(s,...p)=>db.prepare(s).all(...p), run=(s,...p)=>db.prepare(s).run(...p);
 globalThis[Symbol.for("__cloudflare-context__")]={env:{WPU_DB:{prepare:s=>({bind:(...p)=>({all:async()=>({results:q(s,...p)})})})}}};
 try{
   const versions={};
   for(const id of ["a","b"]){
     run("INSERT INTO wpu_persons(id,display_name,birth_date) VALUES(?,'Same Name','1990-01-01')",id);
     run("INSERT INTO wpu_accounts(id,person_id,auth_subject,status) VALUES(?,?,?,'active')",id,id,"subject-"+id);
     run("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,'2025-01-01')",id,id+"@example.test");
     run("INSERT INTO wpu_player_profiles(person_id,public_player_code) VALUES(?,?)",id,"code-"+id);
     versions[id]=randomUUID();
     run("INSERT INTO wpu_player_appearance_v2(person_id,photo_jpeg,photo_version) VALUES(?,?,?)",id,bytes.toString("base64"),versions[id]);
   }
   run("INSERT INTO wpu_organisations(id,name,status) VALUES('org','Test','verified')");
   const programme=JSON.stringify({programme:{title:"Synthetic",date:"2026-01-01",venue:"Venue",timezone:"UTC",divisions:[{id:"d",name:"Doubles",kind:"doubles",capacity:8}]}});
   run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,published_json,published_revision,published_at,actor_account_id) VALUES('e','org','imported','{}',?,1,'2026-01-01','a')",programme);
   const label="Same Name / Same Name";
   const entries=[{id:"pair",label,players:[{key:"one",name:"Same Name",passport:{person:"a",code:"code-a"}},{key:"two",name:"Same Name"}]}];
   const state=JSON.stringify({pairs:[{id:"pair",label,externalPlayers:["one","two"]}]});
   const result=JSON.stringify({pairs:[label]});
   run("INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id) VALUES('e','d',1,'test',?,'a')",JSON.stringify(entries));
   run("INSERT INTO wpu_tournament_runs(event_id,division_id,revision,state_json,public_json,public_revision,actor_account_id,action,detail_json) VALUES('e','d',1,?,?,1,'a','publish','{}')",state,result);
   const before=JSON.stringify(q("SELECT * FROM wpu_tournament_runs"));
   db.exec(migration);
   assert.deepEqual(await publishedPortraits("imported","d",1,[label]),{});
   await setPortraitConsent("a",true,versions.a);await setPortraitConsent("b",true,versions.b);
   const token=id=>q("SELECT public_token FROM wpu_public_portrait_consent WHERE person_id=?",id)[0].public_token;
   const expected={0:[{name:"Same Name",photo:"/api/public/player-portrait/"+token("a")},{name:"Same Name"}]};
   assert.deepEqual(await publishedPortraits("imported","d",1,[label]),expected);
   assert.deepEqual(Buffer.from(await readPublicPortrait(token("a"))),bytes);
   assert.equal(await readPublicPortrait(token("b")),undefined,"same-name unlinked player must not resolve");
   assert.equal(JSON.stringify(q("SELECT * FROM wpu_tournament_runs")),before);
   assert.equal(q("SELECT * FROM wpu_verified_entrant_portrait_slots").length,0,"no backfill");
   run("UPDATE wpu_tournament_runs SET revision=2,action='correct' WHERE event_id='e'");
   assert.deepEqual(await publishedPortraits("imported","d",1,[label]),{});
   assert.equal(await readPublicPortrait(token("a")),undefined);
   run("UPDATE wpu_tournament_runs SET revision=3,public_revision=3,action='publish',state_json=? WHERE event_id='e'",JSON.stringify({pairs:[{id:"pair",label,externalPlayers:["two","one"]}]}));
   assert.deepEqual(await publishedPortraits("imported","d",3,[label]),{});
   assert.equal(await readPublicPortrait(token("a")),undefined);
   run("UPDATE wpu_tournament_runs SET revision=4,public_revision=4,action='publish',state_json=? WHERE event_id='e'",state);
   assert.deepEqual(await publishedPortraits("imported","d",4,[label]),expected);
   await setPortraitConsent("a",false);
   assert.deepEqual(await publishedPortraits("imported","d",4,[label]),{});
   assert.equal(await readPublicPortrait(token("a")),undefined);
   db.exec(sql("sporting-visibility-v1"));
   run("UPDATE wpu_player_appearance_v2 SET photo_jpeg=NULL,photo_version=NULL,avatar_choice=10 WHERE person_id='a'");
   run("UPDATE wpu_player_appearance_v2 SET photo_jpeg=NULL,photo_version=NULL,avatar_choice=12 WHERE person_id='b'");
   const beforeAvatar=q("SELECT * FROM wpu_tournament_runs");
   await setSportingVisibility("a",{public:true});await setSportingVisibility("b",{public:true});
   assert.deepEqual(await publishedPortraits("imported","d",4,[label]),{0:[{name:"Same Name",avatar:"/player-avatars/waypoint-10.webp"},{name:"Same Name"}]});
   const newVersion=randomUUID();
   run("UPDATE wpu_player_appearance_v2 SET photo_jpeg='/9j/2Q==',photo_version=?,avatar_choice=NULL WHERE person_id='a'",newVersion);
   const aPublic=await setSportingVisibility("a",{public:true,photoVersion:newVersion});
   assert.deepEqual(await publishedPortraits("imported","d",4,[label]),{0:[{name:"Same Name",photo:"/api/public/sporting-profile/"+aPublic.url.split("/").at(-1)+"/photo"},{name:"Same Name"}]});
   await setSportingVisibility("a",{public:false});
   assert.deepEqual(await publishedPortraits("imported","d",4,[label]),{});
   assert.deepEqual(q("SELECT * FROM wpu_tournament_runs"),beforeAvatar);
 }finally{db.close();delete globalThis[Symbol.for("__cloudflare-context__")];}
});

