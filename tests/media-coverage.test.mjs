import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {parseStreamLink,courtCoverage} from "../src/lib/public-events/media-contract.ts";
test("only explicit public viewing URLs; credentials, stream keys, arbitrary hosts and tokens rejected",()=>{
 assert.deepEqual(parseStreamLink("https://youtu.be/ZZZZZZZZZZZ"),{provider:"youtube",url:"https://www.youtube.com/watch?v=ZZZZZZZZZZZ"});
 assert.equal(parseStreamLink("https://live.bilibili.com/12345").provider,"bilibili");
 assert.equal(parseStreamLink("https://www.twitch.tv/fictional").provider,"twitch");
 for(const bad of ["rtmp://example.com/secret","https://www.youtube.com.evil.invalid/watch?v=ZZZZZZZZZZZ","https://a:b@www.youtube.com/watch?v=ZZZZZZZZZZZ","https://youtu.be/ZZZZZZZZZZZ?token=secret","https://live.bilibili.com/12345?key=secret","http://www.twitch.tv/fictional","https://www.twitch.tv/fictional#secret","javascript:alert(1)","https://www.youtube.com/watch?v=ZZZZZZZZZZZ&v=XXXXXXXXXXX"])assert.equal(parseStreamLink(bad),null,bad);
});
test("fixture follows its current physical court camera; stale, duplicate and completed coverage hidden",()=>{
 const link=parseStreamLink("https://youtu.be/ZZZZZZZZZZZ"),second=parseStreamLink("https://live.bilibili.com/12345");
 const mappings=[{...link,court:"Court 1"},{...second,court:"Court 2"}];
 const match={code:"V20-01",date:"2027-01-01",time:"09:00",court:"Court 1",courtLabel:"1 号场地",division:"单打",status:"playing",score:[1,0]};
 const feed={version:1,slug:"test",locale:"zh-Hans",title:"虚构赛事",date:match.date,timezone:"Asia/Shanghai",generatedAt:"2027-01-01T01:00:00Z",matches:[match]};
 assert.equal(courtCoverage(feed,mappings)[0].provider,"youtube");
 match.court="Court 2";match.courtLabel="2 号场地";
 assert.equal(courtCoverage(feed,mappings)[0].provider,"bilibili");
 assert.equal(courtCoverage(feed,mappings)[0].matches[0].code,"V20-01");
 assert.deepEqual(courtCoverage(feed,[...mappings,mappings[1]]),[]);
 match.status="complete";assert.deepEqual(courtCoverage(feed,mappings),[]);
});

test("coverage migration cannot insert for an existing unscoped event",()=>{
 const d=new DatabaseSync(":memory:");
 try{
  d.exec("PRAGMA foreign_keys=ON; CREATE TABLE wpu_player_inbox_scopes(event_id TEXT PRIMARY KEY); CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY); INSERT INTO wpu_accounts VALUES('host'); INSERT INTO wpu_player_inbox_scopes VALUES('future-pilot');");
  d.exec(readFileSync(new URL("../database/wpu-media-coverage-v1.sql",import.meta.url),"utf8"));
  const add=d.prepare("INSERT INTO wpu_event_court_media(event_id,court_id,revision,url,provider,published,actor_account_id) VALUES(?,?,?,?,?,?,?)");
  for(const event of ["manshi","harbour","old-acceptance"])assert.throws(()=>add.run(event,"court-1",1,"https://youtu.be/ZZZZZZZZZZZ","youtube",1,"host"),/FOREIGN KEY/);
  add.run("future-pilot","court-1",1,"https://youtu.be/ZZZZZZZZZZZ","youtube",1,"host");
  assert.equal(d.prepare("SELECT count(*) AS n FROM wpu_event_court_media").get().n,1);
 }finally{d.close();}
});
