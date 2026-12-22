import {test} from "node:test";
import assert from "node:assert/strict";
import {newDivision,parseDivisions,divisionIssues,isIndividualEntryKind,publicDivisions} from "../src/lib/events/competition.ts";
import {defaultRotationConfig,parseRotationConfig} from "../src/lib/events/rotation-config.ts";
import {emptyDraft,parseDraft,draftSetupIssues,publishIssues} from "../src/lib/events/model.ts";
import {canSanctionDivision} from "../src/lib/events/sanction.ts";
import {previewSavedRotation} from "../src/lib/tournaments/rotation-preview.ts";
const id=()=>crypto.randomUUID();
const rotation=()=>newDivision("rotational-doubles",id(),[]);
const draft=(divisions)=>({...emptyDraft(),title:"Fictional rotation",date:"2027-01-04",venue:"Synthetic venue",divisions});
test("rotation is selectable as an individual division, round-trips, but cannot publish or sanction",()=>{
 const d=rotation();
 assert.equal(d.capacity,12);assert.equal(d.format,"rotational-doubles");assert.equal(isIndividualEntryKind(d.kind),true);
 assert.deepEqual(d.rotation,defaultRotationConfig());
 assert.deepEqual(parseDraft(draft([d])),draft([d]));
 assert.deepEqual(draftSetupIssues(draft([d])),[]);
 assert.match(publishIssues(draft([d])).join(" "),/private preparation only/);
 assert.equal(canSanctionDivision(d),false);
 assert.deepEqual(publicDivisions([d])[0].rotation,d.rotation);
 const legacy=newDivision("doubles",id(),[]);assert.equal(isIndividualEntryKind(legacy.kind),false);
 assert.deepEqual(parseDraft(draft([legacy])),draft([legacy]));
 assert.deepEqual(publishIssues(draft([legacy])),[]);assert.equal(canSanctionDivision(legacy),true);
 assert.equal("rotation" in publicDivisions([legacy])[0],false);
});
test("rotation rejects incompatible format, ranking, fixed-pair scoring and malformed rules",()=>{
 const d=rotation();
 for(const change of [
   {format:"pools"}, {kind:"doubles"}, {rotation:undefined}, {rotation:{...d.rotation,courts:13}},
   {rotation:{...d.rotation,rounds:0}}, {rotation:{...d.rotation,unknown:true}},
   {rotation:{...d.rotation,scoring:{bestOf:2,settings:d.rotation.scoring.settings}}},
   {entry:{mode:"ranking",track:null,minimum:null,cutoffDate:""}},{matchFormats:{pool:1,knockout:1}},
   {leagueScoring:{mode:"league",win:3,loss:0}}, {poolAdvance:2}
 ])assert.equal(parseDraft(draft([{...d,...change}])),null,JSON.stringify(change));
 assert.equal(parseRotationConfig({...d.rotation,scoring:{...d.rotation.scoring,settings:{...d.rotation.scoring.settings,extra:0}}}),undefined);
 assert.match(divisionIssues([{...d,capacity:3}],"").join(" "),/4 to 48/);
 assert.match(divisionIssues([{...d,capacity:8}],"").join(" "),/four players per court/);
});
test("saved roster preview returns 18 private matches, no internal IDs or personal attributes",()=>{
 const entries=Array.from({length:12},(_,i)=>({id:"entry"+i,label:"Fictional "+i,players:[{key:"raw-id"+i,name:"Fictional "+i,details:{birthDate:"2000-01-01"},passport:{person:"person"+i,code:"private-code"}}]}));
 const r=previewSavedRotation(JSON.stringify(entries),12,defaultRotationConfig());
 assert.equal(r.status,"ready");assert.equal(r.matchCount,18);assert.equal(r.rounds.length,6);
 assert.equal(r.minAppearances,6);assert.equal(r.maxAppearances,6);assert.equal(r.applyEligible,false);
 const partners=new Set();
 for(const round of r.rounds)for(const match of round.matches)for(const side of [match.sideA,match.sideB]){
  const key=[...side].sort().join("/");assert.equal(partners.has(key),false);partners.add(key);
 }
 for(const value of ["raw-id","private-code","2000-01-01","person0"])assert.equal(JSON.stringify(r).includes(value),false);
 entries[1].players[0].passport.person=entries[0].players[0].passport.person;
 assert.equal(previewSavedRotation(JSON.stringify(entries),12,defaultRotationConfig()).status,"invalid");
});
