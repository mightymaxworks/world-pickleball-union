import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {teamUpdateSourceSQL} from "../src/lib/player-updates/team-source.ts";
import {teamPlayerUpdate} from "../src/lib/player-updates/team-model.ts";
import {combinePlayerUpdates} from "../src/lib/player-updates/model.ts";
const id="a2d2e9d7-7a58-8000-8000-000000000001";
const second="a2d2e9d7-7a58-8000-8000-000000000002";
const managed="a2d2e9d7-7a58-8000-8000-000000000003";
test("managed team roster candidates are current, verified, published and account-bound; no stakeholder records",()=>{
 const db=new DatabaseSync(":memory:");
 try{
 db.exec(`CREATE TABLE wpu_accounts(id TEXT,person_id TEXT,status TEXT);
 CREATE TABLE wpu_player_profiles(person_id TEXT);
 CREATE TABLE wpu_auth_emails(account_id TEXT,verified_at TEXT);
 CREATE TABLE wpu_organisations(id TEXT,status TEXT);
 CREATE TABLE wpu_studio_events(id TEXT,slug TEXT,published_json TEXT,organisation_id TEXT);
 CREATE TABLE wpu_private_team_editions(event_id TEXT,revision INTEGER,state_json TEXT);
 INSERT INTO wpu_accounts VALUES('a','p1','active'),('b','p2','active'),('revoked','p1','suspended'),('unverified','p1','active');
 INSERT INTO wpu_player_profiles VALUES('p1'),('p2');
 INSERT INTO wpu_auth_emails VALUES('a','yes'),('b','yes'),('revoked','yes'),('unverified',NULL);
 INSERT INTO wpu_organisations VALUES('verified','verified'),('pending','pending');`);
 const e=db.prepare("INSERT INTO wpu_studio_events VALUES(?,?,?,?)");
 const run=db.prepare("INSERT INTO wpu_private_team_editions VALUES(?,?,?)");
 const roster=(...members)=>JSON.stringify({registration:[{members}]});
 for(const [event,slug,published,host] of [[id,"active-pilot","{}","verified"],[second,"removed-player","{}","verified"],[managed,"private-draft",null,"verified"],["ordinary","manshi-cup","{}","verified"],["harbour","harbour","{}","verified"],["a2d2e9d7-7a58-8000-8000-000000000004","unapproved-host","{}","pending"]]){
  e.run(event,slug,published,host);
  run.run(event,1,roster({person:"p1"},{person:"p2",manual:true}));
 }
 run.run(second,2,roster({person:"p2"}));
 const q=db.prepare(teamUpdateSourceSQL);
 assert.deepEqual(q.all("a").map(row=>row.slug),["active-pilot"]);
 assert.deepEqual(q.all("b").map(row=>row.slug),["removed-player"]);
 for(const account of ["revoked","unverified","missing","a' OR 1=1 --"])assert.equal(q.all(account).length,0);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wpu_private_team_editions").get().n,7);
 }finally{db.close();}
});
const position={date:"2027-01-16",time:"14:00",court:"Court 2"};
const row={key:"private-fixture-id",matchCode:"internal-reference",division:"Team",status:"scheduled",...position};
const input={slug:"fictional-team",divisionId:id,timezone:"Asia/Shanghai",event:{en:"Fictional", "zh-Hans":"虚构赛事"},division:{en:"Open teams","zh-Hans":"公开团体赛"}};
test("nearest confirmed team fixture, latest valid move and active match have correct precedence; no private identifiers",()=>{
 const now=Date.parse("2027-01-16T04:00:00Z");
 const result=teamPlayerUpdate({...input,rows:[{...row,time:"15:00",court:"Court 3",previous:position}]},now);
 assert.equal(result.kind,"schedule-changed");assert.deepEqual(result.previous,position);
 assert.equal(result.href,"/passport/entries?event=fictional-team");
 assert.doesNotMatch(JSON.stringify(result),/private-fixture-id|internal-reference/);
 const active=teamPlayerUpdate({...input,rows:[row,{...row,key:"other",status:"playing",time:"15:00",previous:position}]},now);
 assert.equal(active.kind,"playing");assert.equal(active.previous,undefined);
 assert.equal(teamPlayerUpdate({...input,rows:[{...row,status:"complete"}]},now),undefined);
 assert.equal(teamPlayerUpdate({...input,rows:[row]},Date.parse("2027-01-17T04:00:00Z")),undefined);
 assert.equal(teamPlayerUpdate({...input,rows:[{...row,time:"25:00"}]},now),undefined);
 assert.equal(teamPlayerUpdate({...input,slug:"../private",rows:[row]},now),undefined);
 assert.deepEqual(combinePlayerUpdates([active],[result]),[active],"One card per event/division");
});
