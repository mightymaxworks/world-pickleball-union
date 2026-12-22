import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {test} from "node:test";

// Exact repository migrations in a fresh, local, in-memory SQLite database.
// This tests the storage contract, not a purported live HTTP publication path.
function fixture(capture=[]){
 const db=new DatabaseSync(":memory:");
 const apply=name=>{const source=readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8");capture.push({source});return db.exec(source);};
 for(const name of ["identity-foundation-v1","passwordless-auth-v1","event-studio-v1","event-entries-v1","tournament-run-v1","event-external-rosters-v1","event-organiser-roster-v1","event-archive-v1","private-roster-v1","rotation-draft-v1","rotation-publication-v1"])apply(name);
 const run=(s,...p)=>{const result=db.prepare(s).run(...p);capture.push({s,p});return result;}, rows=(s,...p)=>db.prepare(s).all(...p).map(r=>({...r}));
 for(const id of ["owner","outsider"]){
  run("INSERT INTO wpu_persons(id,display_name) VALUES(?,?)",id,"Fictional "+id);
  run("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)",id,id,id);
  run("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,?)",id,id+"@example.test","2026-01-01");
  run("INSERT INTO wpu_organisations(id,name,status) VALUES(?,?,'verified')",id,"Synthetic "+id);
  run("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES(?,?,'organiser','organisation',?)",id,id,id);
 }
 const division=(id,kind)=>({id,kind,name:"Fictional "+id,capacity:4});
 const programme={title:"Fictional mixed event",date:"2027-01-01",venue:"Fictional venue",timezone:"UTC",divisions:[division("r1","rotational-doubles"),division("r2","rotational-doubles"),division("r3","rotational-doubles"),division("s","singles")]};
 const only={...programme,divisions:[division("r1","rotational-doubles")]};
 for(const [event,org,publicPage,p] of [["mixed","owner",true,programme],["private","owner",false,programme],["foreign","outsider",true,programme],["rotation-only","owner",true,only]]){
  const snapshot=publicPage?JSON.stringify({organiser:org,programme:p,sanctionPolicy:1,...(event!=="rotation-only"?{mixedRotationProgrammeVersion:1}:{})}):null;
  run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,published_json,published_revision,published_at,actor_account_id) VALUES(?,?,?,?,?,?,?,?)",event,org,event,JSON.stringify(p),snapshot,publicPage?1:null,publicPage?"2026-01-01":null,org);
  for(const d of p.divisions.filter(d=>d.kind==="rotational-doubles")){
   const complete=d.id!=="r3",match={id:"R1-M1",status:complete?"complete":"planned",sideA:["a","b"],sideB:["c","d"],...(complete?{games:[[11,7]]}:{})};
   const state={version:1,revision:1,scoring:{bestOf:1},tieBreaks:["wins"],players:["a","b","c","d"],rounds:[{number:1,matches:[match]}]};
   run("INSERT INTO wpu_rotation_drafts(event_id,division_id,event_revision,roster_receipt,roster_digest,revision,state_json,actor_account_id,action,detail_json) VALUES(?,?,1,'synthetic',?,1,?,?,'create','{}')",event,d.id,"0".repeat(64),JSON.stringify(state),org);
   const booking=[{id:match.id,division:d.id,status:complete?"complete":"scheduled",date:"2027-01-01",court:"Court 1",courtId:"c1",start:"10:00",minutes:15,players:["a","b","c","d"],...(complete?{finishedAt:"2027-01-01T10:15:00Z"}:{})}];
   run("INSERT INTO wpu_rotation_active_allocations(event_id,division_id,revision,active,booking_json,actor_account_id) VALUES(?,?,1,1,?,?)",event,d.id,JSON.stringify(booking),org);
  }
 }
 // An ordinary result in the same event must not be overwritten by division
 // publication/withdrawal, nor by the additive migration itself.
 run("INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone) VALUES('mixed','s','Synthetic singles','singles',4,0,0,'SGD','','','{}','2027-01-01','Synthetic','UTC')");
 run("INSERT INTO wpu_tournament_runs(event_id,division_id,revision,state_json,public_json,public_revision,actor_account_id,action,detail_json) VALUES('mixed','s',1,'{}','{\"ordinary\":true}',1,'owner','publish','{}')");
 const protectedRows=()=>({events:rows("SELECT * FROM wpu_studio_events ORDER BY id"),registrations:rows("SELECT * FROM wpu_event_registration ORDER BY event_id,division_id"),ordinary:rows("SELECT * FROM wpu_tournament_runs ORDER BY event_id,division_id")});
 const baseline=protectedRows();
 apply("rotation-division-publication-v1");apply("rotation-division-publication-v1");
 assert.deepEqual(protectedRows(),baseline,"migration is additive and repeatable");
 const snapshot=(division,rev=1,games=[[11,7]])=>({division,runRevision:rev,allocationRevision:rev,totalMatches:1,scoring:{bestOf:1},tieBreaks:["wins"],standings:[{name:"Fictional A",rank:1,played:1,wins:1,losses:0,pointsFor:11,pointsAgainst:7,pointDifference:4}],rounds:[{number:1,matches:[{id:"R1-M1",sideA:["Fictional A","Fictional B"],sideB:["Fictional C","Fictional D"],games,court:"Court 1",date:"2027-01-01",start:"10:00"}]}]});
 const edition=({event="mixed",division="r1",number=1,action="publish",rev=1,actor="owner",projection=snapshot(division,rev)}={})=>run("INSERT INTO wpu_rotation_division_result_editions(event_id,division_id,edition,action,event_revision,run_revision,allocation_revision,receipt,result_json,actor_account_id) VALUES(?,?,?,?,1,?,?,?,?,?)",event,division,number,action,rev,rev,"a".repeat(64),action==="publish"?JSON.stringify(projection):null,actor);
 const visible=()=>rows("SELECT division_id,edition FROM wpu_rotation_division_public_results WHERE event_id='mixed' ORDER BY division_id");
 const correct=(division,rev=1)=>{
  const [r]=rows("SELECT state_json FROM wpu_rotation_drafts WHERE event_id='mixed' AND division_id=?",division);
  const state=JSON.parse(r.state_json);state.revision=rev+1;state.rounds[0].matches[0].games=[[7,11]];
  return run("UPDATE wpu_rotation_drafts SET revision=?,state_json=?,action='correct',detail_json=? WHERE event_id='mixed' AND division_id=?",rev+1,JSON.stringify(state),JSON.stringify({allocationRevision:rev,fixture:"R1-M1",reason:"Fictional correction"}),division);
 };
 return {db,run,rows,edition,visible,snapshot,correct,protectedRows,baseline};
}

test("mixed publication editions protect other divisions and ordinary results through independent correction",()=>{
 const x=fixture();try{
  x.edition();x.edition({division:"r2"});assert.deepEqual(x.visible(),[{division_id:"r1",edition:1},{division_id:"r2",edition:1}]);
  assert.throws(()=>x.correct("r1"),/withdraw this rotation division/);
  assert.throws(()=>x.run("UPDATE wpu_rotation_active_allocations SET revision=2 WHERE event_id='mixed' AND division_id='r2'"),/withdraw this rotation division/);
  x.edition({number:2,action:"withdraw"});assert.deepEqual(x.visible(),[{division_id:"r2",edition:1}]);
  x.correct("r1");assert.throws(()=>x.correct("r2"),/withdraw this rotation division/);
  assert.throws(()=>x.edition({number:3}),/source incomplete or changed/);
  x.edition({number:3,rev:2,projection:x.snapshot("r1",2,[[7,11]])});
  assert.deepEqual(x.visible(),[{division_id:"r1",edition:3},{division_id:"r2",edition:1}]);
  assert.deepEqual(x.protectedRows(),x.baseline);
  assert.deepEqual(x.rows("SELECT edition,action FROM wpu_rotation_division_result_editions WHERE division_id='r1' ORDER BY edition"),[{edition:1,action:"publish"},{edition:2,action:"withdraw"},{edition:3,action:"publish"}]);
 }finally{x.db.close();}
});

test("publication requires a scoped organiser, complete current mixed source and safe projection",()=>{
 const x=fixture();try{
  for(const input of [{event:"private"},{event:"rotation-only"},{division:"r3"},{rev:2},{projection:x.snapshot("r2")}])assert.throws(()=>x.edition(input),/source incomplete or changed/);
  assert.throws(()=>x.edition({actor:"outsider"}),/organiser scope/);
  assert.throws(()=>x.edition({event:"foreign"}),/organiser scope/);
  const leaky=x.snapshot("r1");leaky.standings[0].person_id="private-person";assert.throws(()=>x.edition({projection:leaky}),/source incomplete or changed/);
  const wrong=x.snapshot("r1",1,[[11,9]]);assert.throws(()=>x.edition({projection:wrong}),/source incomplete or changed/);
  const embedded=x.snapshot("r1");embedded.rounds[0].matches[0].sideA[0]={person:"private"};assert.throws(()=>x.edition({projection:embedded}),/source incomplete or changed/);
  const extra=x.snapshot("r1");extra.scoring.private="private";assert.throws(()=>x.edition({projection:extra}),/source incomplete or changed/);
  const moved=x.snapshot("r1");moved.rounds[0].matches[0].court="Wrong court";assert.throws(()=>x.edition({projection:moved}),/source incomplete or changed/);
  const empty=x.snapshot("r1");empty.rounds=[];assert.throws(()=>x.edition({projection:empty}),/source incomplete or changed/);
  x.run("UPDATE wpu_role_assignments SET revoked_at='2026-01-01' WHERE account_id='owner'");
  assert.throws(()=>x.edition(),/organiser scope/);assert.deepEqual(x.visible(),[]);
  assert.deepEqual(x.protectedRows(),x.baseline);
 }finally{x.db.close();}
});

test("duplicate, stale and in-place edition writes fail; suspended hosts lose public visibility",()=>{
 const x=fixture();try{
  assert.throws(()=>x.edition({number:2}),/stale rotation result edition/);
  assert.throws(()=>x.edition({action:"withdraw"}),/stale rotation result edition/);
  x.edition();assert.throws(()=>x.edition(),/stale rotation result edition/);
  assert.throws(()=>x.edition({number:2}),/stale rotation result edition/);
  assert.throws(()=>x.edition({number:2,action:"withdraw",rev:2}),/stale rotation result edition/);
  assert.throws(()=>x.run("UPDATE wpu_rotation_division_result_editions SET result_json='{}'"),/append only/);
  assert.throws(()=>x.run("DELETE FROM wpu_rotation_division_result_editions"),/append only/);
  x.run("UPDATE wpu_organisations SET status='suspended' WHERE id='owner'");assert.deepEqual(x.visible(),[]);
  // Suspension hides the view, but does not silently lift the integrity lock.
  assert.throws(()=>x.correct("r1"),/withdraw this rotation division/);
  x.run("UPDATE wpu_organisations SET status='verified' WHERE id='owner'");assert.deepEqual(x.visible(),[{division_id:"r1",edition:1}]);
  const [publicResult]=x.rows("SELECT * FROM wpu_rotation_division_public_results");
  assert.deepEqual(Object.keys(publicResult),["event_id","division_id","edition","slug","result_json"]);
  assert.ok(!JSON.stringify(publicResult).includes("actor_account_id"));
 }finally{x.db.close();}
});

// Repeat the exact migration and fixture in a real local D1 binding, including
// the racing confirmation where only one edition can be inserted.
test("native isolated D1 keeps mixed snapshots independent and serialises publication",async()=>{
 const captured=[];const local=fixture(captured);const snapshot=local.snapshot;local.db.close();
 const {Miniflare,convertV4MiniflareOptions}=await import("miniflare");
 const {unstable_splitSqlQuery}=await import("wrangler");
 const worker=new Miniflare(convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('QA only')}}",compatibilityDate:"2026-11-18",d1Databases:{WPU_DB:"rotation-division-publication-qa"}}));
 try{
  const db=await worker.getD1Database("WPU_DB");
  const rows=async(s,...p)=>(await db.prepare(s).bind(...p).all()).results;
  for(const operation of captured){
   if(operation.source){for(const sql of unstable_splitSqlQuery(operation.source))if(sql.trim())await db.prepare(sql).run();}
   else await rows(operation.s,...operation.p);
  }
  const state=async()=>({events:await rows("SELECT * FROM wpu_studio_events ORDER BY id"),ordinary:await rows("SELECT * FROM wpu_tournament_runs ORDER BY event_id,division_id"),registrations:await rows("SELECT * FROM wpu_event_registration ORDER BY event_id,division_id")});
  const baseline=await state();
  const edition=(division,number=1,action="publish",rev=1,actor="owner")=>rows("INSERT INTO wpu_rotation_division_result_editions(event_id,division_id,edition,action,event_revision,run_revision,allocation_revision,receipt,result_json,actor_account_id) VALUES('mixed',?,?,?,1,?,?,?,?,?) RETURNING edition",division,number,action,rev,rev,"b".repeat(64),action==="publish"?JSON.stringify(snapshot(division,rev)):null,actor);
  const outcomes=await Promise.allSettled([edition("r1"),edition("r1")]);
  assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);
  assert.match(String(outcomes.find(x=>x.status==="rejected").reason),/stale rotation result edition/);
  await assert.rejects(edition("r2",1,"publish",1,"outsider"),/organiser scope/);
  await assert.rejects(edition("r3"),/source incomplete or changed/);
  await edition("r2");
  await edition("r1",2,"withdraw");
  assert.deepEqual(await rows("SELECT division_id,edition FROM wpu_rotation_division_public_results WHERE event_id='mixed' ORDER BY division_id"),[{division_id:"r2",edition:1}]);
  assert.deepEqual(await state(),baseline);
 }finally{await worker.dispose();}
});

test("post-publication mixed roster import never creates a fixed-pair rotation registration",()=>{
 const x=fixture();try{
  const [m]=x.rows("SELECT draft_json,published_json FROM wpu_studio_events WHERE id='mixed'");
  x.run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,published_json,published_revision,published_at,actor_account_id) VALUES('unreserved','owner','unreserved',?,?,1,'2026-01-01','owner')",m.draft_json,m.published_json);
  // No active lease exists for this newly seeded fictional event.
  for(const id of ["r1","s"])x.run("INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id) VALUES('unreserved',?,1,'synthetic','[]','owner')",id);
  assert.deepEqual(x.rows("SELECT division_id,kind,closes_at,paused FROM wpu_event_registration WHERE event_id='unreserved'"),[{division_id:"s",kind:"singles",closes_at:0,paused:1}]);
  assert.deepEqual(x.rows("SELECT division_id FROM wpu_event_external_rosters WHERE event_id='unreserved' ORDER BY division_id"),[{division_id:"r1"},{division_id:"s"}]);
 }finally{x.db.close();}
});


test("mixed programme launch guard requires the unchanged complete programme and keeps legacy events private",()=>{
 const x=fixture();try{
  const sql=readFileSync(new URL("../database/wpu-rotation-mixed-programme-v1.sql",import.meta.url),"utf8");
  x.db.exec(sql);x.db.exec(sql);assert.deepEqual(x.protectedRows(),x.baseline);
  const [m]=x.rows("SELECT draft_json,published_json FROM wpu_studio_events WHERE id='mixed'");
  x.run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES('pending','owner','pending',?,'owner')",m.draft_json);
  const source=JSON.parse(m.published_json);const bad={...source,programme:{...source.programme,divisions:source.programme.divisions.slice(1)}};
  const launch=p=>x.run("UPDATE wpu_studio_events SET published_json=?,published_revision=revision,published_at='2026-01-01' WHERE id='pending'",JSON.stringify(p));
  assert.throws(()=>launch(bad),/mixed rotation programme changed/);
  assert.throws(()=>launch({...source,rotationResults:[]}),/mixed rotation programme changed/);
  launch(source);assert.equal(x.rows("SELECT published_revision FROM wpu_studio_events WHERE id='pending'")[0].published_revision,1);
  assert.deepEqual(x.rows("SELECT * FROM wpu_rotation_division_public_results"),[]);
 }finally{x.db.close();}
});

test("mixed division service binds confirmations to actor scope, selected division and latest source",async()=>{
 const x=fixture();const key=Symbol.for("__cloudflare-context__");
 // Exact SQL through the same D1 API shape, backed by an isolated local DB.
 globalThis[key]={env:{WPU_DB:{prepare:s=>({bind:(...p)=>({all:async()=>({results:x.rows(s,...p)})})})}}};
 try{
  const {createMixedRotationPublication,hasMixedRotationProgramme,readMixedRotationResults}=await import("../src/lib/tournaments/rotation-division-publication.ts");
  const desk=async(account,event,division)=>{
   const [run]=x.rows("SELECT revision,state_json FROM wpu_rotation_drafts WHERE event_id=? AND division_id=?",event,division);
   const state=JSON.parse(run.state_json),completed=state.rounds[0].matches[0].status==="complete";
   const result=x.snapshot(division,run.revision,state.rounds[0].matches[0].games??[]);
   return {status:"ready",...result,scoredMatches:completed?1:0,rounds:result.rounds.map(r=>({...r,matches:r.matches.map(m=>({...m,status:completed?"complete":"planned"}))}))};
  };
  const service=createMixedRotationPublication(desk);
  assert.equal(await hasMixedRotationProgramme("owner","mixed",1),true);assert.equal(await hasMixedRotationProgramme("outsider","mixed",1),false);
  assert.equal((await service.review("outsider","mixed","r1",1)).status,"invalid");
  assert.equal((await service.review("owner","mixed","r3",1)).status,"invalid");
  const a=await service.review("owner","mixed","r1",1),b=await service.review("owner","mixed","r2",1);
  assert.equal(a.status,"review");assert.equal(b.status,"review");assert.notEqual(a.receipt,b.receipt);
  assert.equal((await service.change("owner","mixed","r2",1,a.receipt)).status,"conflict");
  assert.equal((await service.change("owner","mixed","r1",1,a.receipt)).status,"published");
  assert.equal((await service.change("owner","mixed","r2",1,b.receipt)).status,"published","peer publication does not invalidate this division receipt");
  const publicResults=await readMixedRotationResults("mixed");assert.deepEqual(publicResults.map(x=>x.result.division).sort(),["r1","r2"]);
  assert.ok(!JSON.stringify(publicResults).includes("roster_digest"));
  const current=await service.review("owner","mixed","r1",1);assert.equal(current.status,"published");
  assert.equal((await service.change("owner","mixed","r1",1,current.receipt,true)).status,"withdrawn");
  assert.deepEqual((await readMixedRotationResults("mixed")).map(x=>x.result.division),["r2"]);
  const beforeCorrection=await service.review("owner","mixed","r1",1);x.correct("r1");
  assert.equal((await service.change("owner","mixed","r1",1,beforeCorrection.receipt)).status,"conflict");
  const corrected=await service.review("owner","mixed","r1",1);assert.equal(corrected.status,"review");
  assert.equal((await service.change("owner","mixed","r1",1,corrected.receipt)).status,"published");
  assert.deepEqual((await readMixedRotationResults("mixed")).find(x=>x.result.division==="r1").result.rounds[0].matches[0].games,[[7,11]]);
  assert.deepEqual(x.protectedRows(),x.baseline);
 }finally{delete globalThis[key];x.db.close();}
});


test("canonical Event Studio public programme passes guarded launch without exposing private venue IDs",async()=>{
 const x=fixture();try{
  const {randomUUID}=await import("node:crypto");
  const {newDivision}=await import("../src/lib/events/competition.ts");
  const {emptyDraft,parseDraft,publicProgramme,publishIssues}=await import("../src/lib/events/model.ts");
  const rotation=newDivision("rotational-doubles",randomUUID(),[]),ordinary={...newDivision("doubles",randomUUID(),[rotation]),capacity:3,format:"round-robin"};
  const draft=parseDraft({...emptyDraft(),title:"Synthetic canonical",date:"2030-05-25",venue:"Synthetic",venueId:randomUUID(),venueCourtIds:[randomUUID()],divisions:[rotation,ordinary]});
  assert.ok(draft);assert.ok(publishIssues(draft).length);assert.deepEqual(publishIssues(draft,true),[]);
  assert.ok(publishIssues({...draft,divisions:[rotation]},true).length,"Rotation-only still needs verified final results.");
  const guarded=readFileSync(new URL("../database/wpu-rotation-mixed-programme-v1.sql",import.meta.url),"utf8");x.db.exec(guarded);
  x.run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES('canonical','owner','canonical',?,'owner')",JSON.stringify(draft));
  const publicJSON=JSON.stringify({organiser:"Synthetic",programme:publicProgramme(draft),sanctionPolicy:1,mixedRotationProgrammeVersion:1});
  assert.ok(!publicJSON.includes("venueCourtIds"));
  x.run("UPDATE wpu_studio_events SET published_json=?,published_revision=revision,published_at='2026-01-01' WHERE id='canonical'",publicJSON);
  assert.deepEqual(x.rows("SELECT published_revision FROM wpu_studio_events WHERE id='canonical'"),[{published_revision:1}]);
 }finally{x.db.close();}
});

test("court activation preserves private history exclusion and opens only a current guarded mixed programme",async()=>{
 const x=fixture();try{
  const {rotationActivationPublicationPredicate}=await import("../src/lib/tournaments/rotation-activation-gate.ts");
  const {randomUUID}=await import("node:crypto");
  const {newDivision}=await import("../src/lib/events/competition.ts");
  const {emptyDraft,parseDraft,publicProgramme}=await import("../src/lib/events/model.ts");
  const rotation=newDivision("rotational-doubles",randomUUID(),[]),ordinary=newDivision("doubles",randomUUID(),[rotation]);
  const draft=parseDraft({...emptyDraft(),title:"Synthetic mixed activation",date:"2030-05-25",venue:"Synthetic",divisions:[rotation,ordinary]});
  assert.ok(draft);
  const {id}=rotation;
  const programme=publicProgramme(draft),mixed=JSON.stringify({organiser:"Synthetic",programme,sanctionPolicy:1,mixedRotationProgrammeVersion:1});
  const plain=JSON.stringify({organiser:"Synthetic",programme,sanctionPolicy:1});
  const add=event=>x.run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES(?,'owner',?,?,'owner')",event,event,JSON.stringify(draft));
  const publish=(event,json)=>x.run("UPDATE wpu_studio_events SET published_json=?,published_revision=revision,published_at='2026-01-01' WHERE id=?",json,event);
  const allowed=(event,division=id)=>x.rows(`SELECT CASE WHEN ${rotationActivationPublicationPredicate} THEN 1 ELSE 0 END AS allowed FROM wpu_studio_events e JOIN (SELECT ? AS division_id) r WHERE e.id=?`,division,event)[0].allowed;
  add("activate-private");assert.equal(allowed("activate-private"),1);
  add("activate-old");publish("activate-old",plain);assert.equal(allowed("activate-old"),0);
  x.run("UPDATE wpu_studio_events SET published_json=NULL,published_revision=NULL,published_at=NULL WHERE id='activate-old'");
  assert.equal(allowed("activate-old"),0,"an ordinary publication history still blocks activation");
  add("activate-unguarded");publish("activate-unguarded",mixed);assert.equal(allowed("activate-unguarded"),0);
  x.db.exec(readFileSync(new URL("../database/wpu-rotation-mixed-programme-v1.sql",import.meta.url),"utf8"));
  add("activate-mixed");publish("activate-mixed",mixed);assert.equal(allowed("activate-mixed"),1);
  assert.equal(allowed("activate-mixed",ordinary.id),0);assert.equal(allowed("activate-mixed","missing"),0);
  x.run("UPDATE wpu_studio_events SET revision=revision+1 WHERE id='activate-mixed'");assert.equal(allowed("activate-mixed"),0);
 }finally{x.db.close();}
});
