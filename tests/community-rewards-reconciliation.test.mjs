import assert from "node:assert/strict";
import {test} from "node:test";
import {metazoneTemplate} from "../src/lib/community-rewards/policy.ts";
import {reconcileFictionalAwards} from "../src/lib/community-rewards/award-reconciliation.ts";
const scope={programme:"demo-programme",season:"demo-season",event:"fictional:week-1"};
const input={mode:"fictional-preview",level:"weekly",policy:metazoneTemplate(),
 players:[{id:"a",attended:true,placement:1},{id:"b",attended:true,placement:2}],
 matches:[{id:"m1",left:["a"],right:["b"],result:"left"}]};
test("initial award preview and a replay produce one receipt, not two sets of points",()=>{
 const result=reconcileFictionalAwards(scope,input,null,null);
 assert.equal(result.status,"preview");
 const r=result.receipt;assert.equal(r.edition,1);assert.equal(r.releaseEligible,false);
 assert.deepEqual(r.deltas,[{playerId:"a",seasonPoints:45,walletPoints:45},{playerId:"b",seasonPoints:30,walletPoints:30}]);
 const retry=reconcileFictionalAwards(scope,{...input,players:[...input.players].reverse()},r,r.digest);
 assert.equal(retry.status,"unchanged");assert.equal(retry.receipt.digest,r.digest);
});
test("verified correction preview only yields deltas and preserves original edition",()=>{
 const r=reconcileFictionalAwards(scope,input,null,null).receipt;
 const corrected={...input,players:[{id:"a",attended:true,placement:2},{id:"b",attended:true,placement:1}],matches:[{...input.matches[0],result:"right"}]};
 assert.equal(reconcileFictionalAwards(scope,corrected,r,r.digest).status,"invalid");
 const next=reconcileFictionalAwards(scope,corrected,r,r.digest,"Fictional score reversed");
 assert.equal(next.status,"preview");assert.equal(next.receipt.edition,2);assert.equal(next.receipt.previousDigest,r.digest);
 assert.deepEqual(next.receipt.deltas,[{playerId:"a",seasonPoints:-15,walletPoints:-15},{playerId:"b",seasonPoints:15,walletPoints:15}]);
 assert.equal(reconcileFictionalAwards(scope,corrected,next.receipt,r.digest,"Stale").status,"conflict");
 assert.equal(reconcileFictionalAwards(scope,{...corrected,policy:{...input.policy,version:2}},r,r.digest,"Changed policy").status,"invalid");
 const altered=structuredClone(r);altered.awards[0].walletPoints=999;
 assert.equal(reconcileFictionalAwards(scope,corrected,altered,r.digest,"Altered").status,"invalid");
});
test("withdrawal removes previous credits and cross-scope/real event issuance is denied",()=>{
 const r=reconcileFictionalAwards(scope,input,null,null).receipt;
 const withdrawn={...input,players:input.players.map(p=>({id:p.id,attended:false})),matches:[{...input.matches[0],result:"cancelled"}]};
 const result=reconcileFictionalAwards(scope,withdrawn,r,r.digest,"Fictional event withdrawn");
 assert.equal(result.status,"preview");
 assert.deepEqual(result.receipt.deltas,[{playerId:"a",seasonPoints:-45,walletPoints:-45},{playerId:"b",seasonPoints:-30,walletPoints:-30}]);
 assert.equal(reconcileFictionalAwards({...scope,event:"real-event"},input,null,null).status,"invalid");
 assert.equal(reconcileFictionalAwards({...scope,season:"other"},input,r,r.digest,"Different season").status,"invalid");
});
