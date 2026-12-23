import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {projectPlayerUpdates,statusAt,updateCopy} from "../src/lib/player-updates/model.ts";
import {playerUpdateSourceSQL} from "../src/lib/player-updates/source.ts";
const labels={en:"Synthetic event","zh-Hans":"虚构赛事"};
const base=(i,status="confirmed",extra={})=>({id:"entry-"+i,slug:"fictional-cup",divisionId:"00000000-0000-4000-8000-"+String(i).padStart(12,"0"),event:labels,division:{en:"Open doubles","zh-Hans":"公开双打"},date:"2027-01-16",timezone:"Asia/Shanghai",status,holdUntil:null,canPay:false,...extra});
const booking={date:"2027-01-16",time:"14:30",court:"Court 3",timezone:"Asia/Shanghai",active:false};
const old={date:booking.date,time:"14:00",court:"Court 2"};
const project=(entries,assignments=new Map(),changes=new Map(),results=new Set())=>projectPlayerUpdates({entries,assignments,changes,results,nowSeconds:1000});
test("priority, safe current assignment and expired offers; never invent a court call",()=>{
 const entries=[base(1,"waitlisted"),base(2,"offered",{holdUntil:1200}),base(3,"offered",{holdUntil:999}),base(4),base(5),base(6)];
 const matches=new Map([["entry-4",booking],["entry-5",{...booking,time:"15:00",active:true}],["entry-6",booking]]);
 const changes=new Map([["entry-4",[{before:old,after:booking}]],["entry-6",[{before:old,after:{...booking,court:"Court 9"}}]]]);
 const feed=project(entries,matches,changes);
 assert.deepEqual(feed.map(u=>u.kind),["playing","schedule-changed","place","scheduled","waitlist","expired"]);
 assert.deepEqual(feed.find(u=>u.kind==="schedule-changed").previous,old);
 assert.equal(feed.find(u=>u.kind==="scheduled").previous,undefined);
 assert.equal(feed.find(u=>u.kind==="expired").deadline,undefined);
 assert.equal(feed.find(u=>u.kind==="place").deadline,1200);
 assert.ok(feed.every(u=>u.href.startsWith("/events/")||u.href.startsWith("/passport/entries?")));
 assert.doesNotMatch(JSON.stringify(feed),/entry-\d|secret|playerId|matchCode/);
});
test("current entry wins over old or duplicated rows; results require a confirmed entry",()=>{
 const older=base(1,"withdrawn",{id:"older"}),current=base(1,"confirmed");
 const resultKey=current.slug+"/"+current.divisionId;
 const feed=project([older,current,current,base(2,"waitlisted")],new Map([["entry-1",booking]]),new Map(),new Set([resultKey,base(2).slug+"/"+base(2).divisionId]));
 assert.equal(feed.length,2);assert.equal(feed.find(u=>u.kind==="results").href,"/events/"+resultKey.replace("/","/results/"));
 assert.equal(feed.filter(u=>u.kind==="waitlist").length,1);
 assert.equal(statusAt("ready",1000,1000),"expired");assert.equal(statusAt("confirmed",1,1000),"confirmed");
});
test("rejects invalid route segments and malformed positions, both selected languages have every status",()=>{
 const malformed=base(1,"confirmed",{slug:"../private"});
 const feed=project([malformed,base(2)],new Map([["entry-2",{...booking,time:"25:30"}]]));
 assert.equal(feed.length,1);assert.equal(feed[0].kind,"confirmed");
 assert.deepEqual(Object.keys(updateCopy.en.kinds).sort(),Object.keys(updateCopy["zh-Hans"].kinds).sort());
 assert.ok(Object.values(updateCopy["zh-Hans"].kinds).every(label=>/[\p{Script=Han}]/u.test(label)));
});
test("SQL reads only verified active player's published entries, including partners, and never writes",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec(`CREATE TABLE wpu_accounts(id TEXT,person_id TEXT,status TEXT);
   CREATE TABLE wpu_player_profiles(person_id TEXT PRIMARY KEY);
   CREATE TABLE wpu_auth_emails(account_id TEXT,verified_at TEXT);
   CREATE TABLE wpu_organisations(id TEXT,status TEXT);
   CREATE TABLE wpu_studio_events(id TEXT,slug TEXT,published_json TEXT,organisation_id TEXT);
   CREATE TABLE wpu_event_registration(event_id TEXT,division_id TEXT,division_name TEXT,event_date TEXT,time_zone TEXT);
   CREATE TABLE wpu_event_entries(id TEXT,status TEXT,hold_until INTEGER,created_at INTEGER,payer_id TEXT,event_id TEXT,division_id TEXT,lead_id TEXT,partner_id TEXT);
   INSERT INTO wpu_accounts VALUES('a','p1','active'),('b','p2','active'),('unverified','p1','active'),('revoked','p1','suspended');
   INSERT INTO wpu_player_profiles VALUES('p1'),('p2');
   INSERT INTO wpu_auth_emails VALUES('a','yes'),('b','yes'),('revoked','yes'),('unverified',NULL);
   INSERT INTO wpu_organisations VALUES('allowed','verified'),('not-allowed','pending');
   INSERT INTO wpu_studio_events VALUES('public','fictional','{}','allowed'),('draft','draft-event',NULL,'allowed'),('blocked','blocked-event','{}','not-allowed');
   INSERT INTO wpu_event_registration VALUES('public','d1','Singles','2027-01-16','Asia/Shanghai'),('draft','d1','Singles','2027-01-16','Asia/Shanghai'),('blocked','d1','Singles','2027-01-16','Asia/Shanghai');
   INSERT INTO wpu_event_entries VALUES('own','confirmed',NULL,1,NULL,'public','d1','p1',NULL),('partner','confirmed',NULL,2,NULL,'public','d1','p2','p1'),('another','offered',99,3,NULL,'public','d1','p2',NULL),('private','confirmed',NULL,4,NULL,'draft','d1','p1',NULL),('unapproved','confirmed',NULL,5,NULL,'blocked','d1','p1',NULL);`);
  const before=db.prepare("SELECT * FROM wpu_event_entries ORDER BY id").all();
  const query=db.prepare(playerUpdateSourceSQL);
  assert.deepEqual(query.all("a").map(r=>r.id),["partner","own"]);
  assert.deepEqual(query.all("b").map(r=>r.id),["another","partner"]);
  for(const forbidden of ["unverified","revoked","missing","a' OR 1=1 --"])assert.equal(query.all(forbidden).length,0);
  assert.deepEqual(db.prepare("SELECT * FROM wpu_event_entries ORDER BY id").all(),before);
 }finally{db.close();}
});
