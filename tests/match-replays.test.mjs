import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {parseReplayLink,projectReplays} from "../src/lib/public-events/replay-contract.ts";
test("public VOD links only, no live channels, private links or signed credentials",()=>{
 assert.equal(parseReplayLink("https://youtu.be/ZZZZZZZZZZZ").provider,"youtube");
 assert.equal(parseReplayLink("https://www.bilibili.com/video/BV1234567890").provider,"bilibili");
 assert.equal(parseReplayLink("https://www.twitch.tv/videos/123456").provider,"twitch");
 for(const bad of ["https://live.bilibili.com/123","https://www.twitch.tv/fictional","https://www.twitch.tv/videos/123?token=secret","https://www.youtube.com/watch?v=ZZZZZZZZZZZ&key=x","https://bilibili.com.evil.invalid/video/BV1234567890","https://a:b@www.twitch.tv/videos/123","http://www.twitch.tv/videos/123"])assert.equal(parseReplayLink(bad),null,bad);
});
test("a replay remains attached to one current publicly completed match; withdrawal, reopened and ambiguous matches excluded",()=>{
 const m={code:"V20-01",date:"2027-01-01",time:"09:00",court:"Court 1",courtLabel:"1 号场地",division:"单打",status:"complete",score:[11,9],teams:["Private A","Private B"]};
 const f={version:1,slug:"test",locale:"zh-Hans",title:"虚构赛事",date:m.date,timezone:"Asia/Shanghai",generatedAt:"2027-01-01T01:00:00Z",matches:[m]};
 const r={code:m.code,url:"https://www.twitch.tv/videos/123456",provider:"twitch",published:true};
 assert.equal(projectReplays(f,[r])[0].code,m.code);assert.equal("score" in projectReplays(f,[r])[0],false);assert.equal("teams" in projectReplays(f,[r])[0],false);
 m.court="Court 2";m.courtLabel="2 号场地";assert.equal(projectReplays(f,[r])[0].courtLabel,"2 号场地");
 assert.deepEqual(projectReplays(f,[{...r,published:false}]),[]);assert.deepEqual(projectReplays(f,[r,r]),[]);
 assert.deepEqual(projectReplays({...f,matches:[m,{...m,code:"v20-01"}]},[r]),[]);m.status="playing";assert.deepEqual(projectReplays(f,[r]),[]);
});
test("the replay ledger has no historical backfill and rejects unscoped events",()=>{
 const d=new DatabaseSync(":memory:");try{
 d.exec("PRAGMA foreign_keys=ON; CREATE TABLE wpu_player_inbox_scopes(event_id TEXT PRIMARY KEY); CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY); INSERT INTO wpu_accounts VALUES('host'); INSERT INTO wpu_player_inbox_scopes VALUES('future-pilot');");
 d.exec(readFileSync(new URL("../database/wpu-match-replays-v1.sql",import.meta.url),"utf8"));
 const add=d.prepare("INSERT INTO wpu_event_match_replays(event_id,match_code,revision,url,provider,published,actor_account_id) VALUES(?,?,?,?,?,?,?)");
 for(const event of ["manshi","harbour","old-acceptance"])assert.throws(()=>add.run(event,"V20-01",1,"https://www.twitch.tv/videos/123456","twitch",1,"host"),/FOREIGN KEY/);
 add.run("future-pilot","V20-01",1,"https://www.twitch.tv/videos/123456","twitch",1,"host");
 assert.equal(d.prepare("SELECT count(*) AS n FROM wpu_event_match_replays").get().n,1);
 }finally{d.close();}
});