import test from "node:test";
import assert from "node:assert/strict";
import {createPublicClient,displayUrl,projectDisplayV1} from "../packages/waypoint-public-sdk/index.mjs";
const slug="fictional-pilot";
const feed={version:1,slug,locale:"zh-Hans",title:"演练赛事",date:"2027-01-16",timezone:"Asia/Shanghai",generatedAt:"2027-01-16T01:00:00.000Z",matches:[{code:"m-1",date:"2027-01-16",time:"09:00",court:"Court 1",courtLabel:"1 号球场",division:"单打",status:"playing",score:[3,2],actor:"private",token:"private"},{code:"m-2",date:"2027-01-16",time:"09:15",court:"Court 2",courtLabel:"2 号球场",division:"双打",status:"complete",score:[11,7]}],calls:[{id:"call1",slug,code:"m-1",date:"2027-01-16",court:"Court 1",time:"09:00",account:"private"}],secret:"private"};
test("client uses configured HTTPS origin, public read-only GET with no credentials, and language-specific projection",async()=>{
 const client=createPublicClient({origin:"https://example.test",fetchImpl:async(url,init)=>{
  assert.equal(String(url),"https://example.test/events/fictional-pilot/display/feed?lang=zh-Hans");
  assert.equal(init.method,"GET");assert.equal(init.credentials,"omit");assert.equal(init.redirect,"error");assert.equal(init.cache,"no-store");
  return Response.json(feed);
 }});
 const data=await client.display(slug,"zh-Hans");
 assert.deepEqual(data.matches[0].score,[3,2]);assert.equal(data.matches[1].score,undefined);
 assert.doesNotMatch(JSON.stringify(data),/private|secret|token|actor|account/);assert.equal(data.calls[0].id,"call1");
 for(const origin of ["http://example.test","https://user:pass@example.test","https://example.test/path","https://example.test?key=private","https://example.test:8443"])
  assert.throws(()=>displayUrl(origin,slug),e=>e.kind==="configuration");
 assert.throws(()=>displayUrl("https://example.test","../other"),e=>e.kind==="configuration");
});
test("fail closed on absent, wrong schema, duplicates or requested language, no fallback private data",async()=>{
 for(const v of [{...feed,version:2},{...feed,locale:"en"},{...feed,slug:"other"},{...feed,matches:[feed.matches[0],feed.matches[0]]}])
  assert.throws(()=>projectDisplayV1(v,{slug,locale:"zh-Hans"}),e=>e.kind==="contract");
 const client=createPublicClient({origin:"https://example.test",fetchImpl:async()=>new Response("missing",{status:404})});
 await assert.rejects(client.display(slug),e=>e.kind==="missing");
 const bad=createPublicClient({origin:"https://example.test",fetchImpl:async()=>Response.json({version:2})});
 await assert.rejects(bad.display(slug),e=>e.kind==="contract");
 const down=createPublicClient({origin:"https://example.test",fetchImpl:async()=>{throw Error("offline");}});
 await assert.rejects(down.display(slug),e=>e.kind==="unavailable");
});
