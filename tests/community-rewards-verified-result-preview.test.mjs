import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {test} from "node:test";
import {metazoneTemplate,parseCommunityPolicy} from "../src/lib/community-rewards/policy.ts";
import {previewVerifiedRoundRobin} from "../src/lib/community-rewards/verified-result-preview.ts";
const id="71ea751c-b96b-4fa3-bd5b-53c05dcf6ce1";
function fixture(doubles=false){
 const policy=metazoneTemplate();
 policy.levels.weekly.maxScoredWins=2;
 const d={id:"division",name:"Fictional division",kind:doubles?"doubles":"singles",format:"round-robin",registered:1,locked:1,
  liveRevision:7,verifiedRevision:7,total:3,missingScores:0,missingCourts:0,drawLocked:0,block:null};
 const row=(pair,place,wins)=>({pair,place,wins,losses:2-wins,difference:0});
 const match=(id,a,b)=>({id,round:1,a,b,outcome:{kind:"score",a:11,b:5}});
 const lockedEntries=["p0","p1","p2"].map((p,i)=>({entryId:"entry-"+i,players:[{personId:p,activeVerified:true},
  ...(doubles?[{personId:"partner-"+i,activeVerified:true}]:[])]}));
 return {event:{id,organisationId:"org",publication:1,excluded:false},assignment:{eventId:id,organisationId:"org",policyVersion:policy.version,policyDigest:createHash("sha256").update(JSON.stringify(parseCommunityPolicy(policy))).digest("hex"),level:"weekly"},
  closeoutSnapshot:{eventId:id,publication:1},closeout:{status:"closed",eventBlock:null,divisions:[d],basis:null,receipt:{edition:2,signedAt:"2026-12-01",divisions:[{id:d.id,name:d.name,verifiedRevision:7}]}},
  division:{id:d.id,liveRevision:7,verifiedRevision:7,lockedEntries,result:{pairs:["Identical name","Identical name","Other"],
   ...(doubles?{}:{entrantKind:"singles"}),matches:[match("m1",0,1),match("m2",0,2),match("m3",1,2)],
   standings:[row(0,1,2),row(1,2,1),row(2,3,0)]}},policy};
}
test("a signed verified singles or doubles round robin previews points by Passport identity, never name",()=>{
 for(const doubles of [false,true]){
  const input=fixture(doubles),before=structuredClone(input);
  const preview=previewVerifiedRoundRobin(input);
  assert.equal(preview.status,"preview");assert.equal(preview.releaseEligible,false);
  assert.equal(preview.rows.length,doubles?6:3);
  assert.deepEqual(preview.rows.filter(r=>r.playerId.startsWith("p")&&!r.playerId.startsWith("partner")).map(r=>r.seasonPoints),[50,35,25]);
  if(doubles)assert.deepEqual(preview.rows.filter(r=>r.playerId.startsWith("partner")).map(r=>r.walletPoints),[50,35,25]);
  assert.equal(preview.source.receiptEdition,2);assert.equal(preview.source.verifiedRevision,7);
  assert.deepEqual(input,before);
 }
});
test("protected, managed and configured acceptance events, unmatched event assignment and organisation fail closed",()=>{
 const previous=process.env.WPU_TOURNAMENT_TEST_EVENT_ID;
 try{
  process.env.WPU_TOURNAMENT_TEST_EVENT_ID=id;
  assert.equal(previewVerifiedRoundRobin(fixture()).status,"blocked");
 }finally{
  if(previous===undefined)delete process.env.WPU_TOURNAMENT_TEST_EVENT_ID;else process.env.WPU_TOURNAMENT_TEST_EVENT_ID=previous;
 }
 for(const eventId of ["6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","efe4f8c4-dbef-4cef-9dcb-8b04e924d732","598b1767-c47b-4f64-bf28-c340c46f6bf8","a2d2e9d7-7a58-8000-8000-000000000001"]){
  const f=fixture();f.event.id=f.assignment.eventId=f.closeoutSnapshot.eventId=eventId;
  assert.equal(previewVerifiedRoundRobin(f).status,"blocked");
 }
 for(const edit of [f=>f.event.excluded=true,f=>f.assignment.eventId="another",f=>f.assignment.organisationId="other"]){
  const f=fixture();edit(f);assert.equal(previewVerifiedRoundRobin(f).status,"blocked");
 }
});
test("requires current signed publication and exact division revision, with no unsupported mixed programme",()=>{
 for(const edit of [f=>f.closeoutSnapshot.eventId="another",f=>f.event.publication++,f=>f.closeout.status="needs-review",f=>f.closeout.receipt=null,
  f=>f.division.liveRevision++,f=>f.closeout.receipt.divisions[0].verifiedRevision--,
  f=>f.closeout.divisions.push({...f.closeout.divisions[0],id:"two"}),
  f=>f.closeout.divisions[0].format="pools",f=>f.closeout.divisions[0].kind="team",
  f=>f.policy.levels.weekly.win++,f=>f.assignment.policyVersion++,f=>f.policy.levels.weekly.maxScoredWins=null]){
  const f=fixture();edit(f);assert.equal(previewVerifiedRoundRobin(f).status,"blocked");
 }
});
test("unlinked and duplicated identities, missing or repeated match, walkover and tied podium cannot generate rewards",()=>{
 for(const edit of [f=>f.division.lockedEntries[0].players[0].activeVerified=false,
  f=>f.division.lockedEntries[0].players[0].personId="p1",
  f=>f.division.lockedEntries.pop(),f=>f.division.result.matches.pop(),
  f=>f.division.result.matches[1].id="m1",
  f=>f.division.result.matches[1].b=1,
  f=>f.division.result.matches[0].outcome={kind:"walkover",winner:"a"},
  f=>f.division.result.standings[1].place=1,f=>f.division.result.standings[1].wins=0]){
  const f=fixture();edit(f);const p=previewVerifiedRoundRobin(f);assert.equal(p.status,"blocked");assert.equal(p.releaseEligible,false);
 }
});
