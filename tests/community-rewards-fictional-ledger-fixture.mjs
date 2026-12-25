import assert from "node:assert/strict";
import {metazoneTemplate} from "../src/lib/community-rewards/policy.ts";
import {createProgrammeDraft,createSeasonDraft,reviseProgrammePolicy} from "../src/lib/community-rewards/draft-service.ts";
import {recordFictionalAwards,fictionalSeasonStandings} from "../src/lib/community-rewards/fictional-ledger.ts";
export async function exerciseFictionalLedger(run,apply){
 for(const name of ["identity-foundation-v1","passwordless-auth-v1","event-studio-v1","community-rewards-drafts-v1"])await apply(name);
 for(const account of ["owner","other"]){
  await run("INSERT INTO wpu_persons(id,display_name) VALUES(?,?)",account,account);
  await run("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)",account,account,account);
  await run("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES(?,?,datetime('now'))",account,account+"@example.test");
 }
 await run("INSERT INTO wpu_organisations(id,name,status) VALUES('org','Fictional Club','verified'),('other-org','Other','verified')");
 await run("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('grant','owner','organiser','organisation','org'),('other-grant','other','organiser','organisation','other-org')");
 await run("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES('protected','org','protected','{}','owner')");
 const protectedBefore=await run("SELECT * FROM wpu_studio_events");
 const created=await createProgrammeDraft("owner","org","Fictional",metazoneTemplate());assert.equal(created.status,"ready");
 const programme=created.programme.id;
 const draft=await createSeasonDraft("owner",programme,1,{timezone:"Asia/Shanghai",start:"2027-01-01",end:"2027-06-30",weeklyDay:6,monthlyDay:31,championshipDate:"2027-06-30"});
 assert.equal(draft.status,"ready");const season=draft.season;
 const a="fictional:a",b="fictional:b",event="fictional:week-1";
 const evidence={mode:"fictional-preview",level:"weekly",players:[{id:a,attended:true,placement:1},{id:b,attended:true,placement:2}],matches:[{id:"m1",left:[a],right:[b],result:"left"}]};
 assert.equal((await recordFictionalAwards("owner",season,event,evidence,null)).status,"unavailable");
 await apply("community-rewards-fictional-ledger-v1");await apply("community-rewards-fictional-ledger-v1");
 assert.equal((await recordFictionalAwards("other",season,event,evidence,null)).status,"unavailable");
 assert.equal(await fictionalSeasonStandings("other",season),undefined);
 assert.equal((await recordFictionalAwards("owner",season,"protected",evidence,null)).status,"invalid");
 assert.equal((await recordFictionalAwards("owner",season,event,{...evidence,players:[{id:"actual-passport",attended:true}]},null)).status,"invalid");
 const first=await Promise.all([recordFictionalAwards("owner",season,event,evidence,null),recordFictionalAwards("owner",season,event,evidence,null)]);
 assert.equal(first.filter(r=>r.status==="preview").length,1);
 assert.equal(first.filter(r=>r.status==="unchanged").length,1);
 const r=first[0].receipt;
 assert.equal((await recordFictionalAwards("owner",season,event,evidence,null)).status,"unchanged");
 assert.deepEqual((await fictionalSeasonStandings("owner",season)).rows.map(x=>[x.playerId,x.seasonPoints,x.walletPoints]),[[a,45,45],[b,30,30]]);
 const nextPolicy=metazoneTemplate();nextPolicy.version=2;nextPolicy.levels.weekly.win=100;
 assert.equal((await reviseProgrammePolicy("owner",programme,1,"Fictional",nextPolicy)).status,"ready");
 const correction={...evidence,players:[{id:a,attended:true,placement:2},{id:b,attended:true,placement:1}],matches:[{...evidence.matches[0],result:"right"}]};
 const result=await recordFictionalAwards("owner",season,event,correction,r.digest,"Fictional correction");
 assert.equal(result.status,"preview");assert.equal(result.receipt.policyVersion,1);
 assert.deepEqual((await fictionalSeasonStandings("owner",season)).rows.map(x=>[x.playerId,x.seasonPoints,x.walletPoints]),[[b,45,45],[a,30,30]]);
 assert.equal((await recordFictionalAwards("owner",season,event,evidence,r.digest,"Stale")).status,"conflict");
 await assert.rejects(()=>run("UPDATE wpu_community_reward_fictional_receipts SET actor_account_id='other'"),/immutable fictional award receipt/);
 await assert.rejects(()=>run("DELETE FROM wpu_community_reward_fictional_receipts"),/immutable fictional award receipt/);
 assert.equal((await run("SELECT count(*) n FROM wpu_community_reward_fictional_receipts"))[0].n,2);
 await run("UPDATE wpu_role_assignments SET revoked_at=datetime('now') WHERE id='grant'");
 assert.equal(await fictionalSeasonStandings("owner",season),undefined);
 assert.equal((await recordFictionalAwards("owner",season,event,correction,result.receipt.digest)).status,"unavailable");
 assert.deepEqual(await run("SELECT * FROM wpu_studio_events"),protectedBefore);
}
