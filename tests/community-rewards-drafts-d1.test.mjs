import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {unstable_splitSqlQuery} from 'wrangler';
import {metazoneTemplate} from '../src/lib/community-rewards/policy.ts';
import {createProgrammeDraft,reviseProgrammePolicy,createSeasonDraft,loadSeasonDraft} from '../src/lib/community-rewards/draft-service.ts';
test('native isolated D1 retains old policy edition and serializes duplicate season drafts',async()=>{
 const worker=new Miniflare(convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('QA only')}}",compatibilityDate:"2026-11-18",d1Databases:{WPU_DB:"community-reward-drafts-qa"}}));
 const key=Symbol.for('__cloudflare-context__');
 try{
  const db=await worker.getD1Database('WPU_DB');globalThis[key]={env:{WPU_DB:db}};
  const run=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
  for(const name of ['identity-foundation-v1','passwordless-auth-v1','event-studio-v1','community-rewards-drafts-v1','community-rewards-drafts-v1']){
    for(const sql of unstable_splitSqlQuery(readFileSync(new URL('../database/wpu-'+name+'.sql',import.meta.url),'utf8')))if(sql.trim())await db.prepare(sql).run();
  }
  await run("INSERT INTO wpu_persons(id,display_name) VALUES('owner','Fictional owner')");
  await run("INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES('a','owner','synthetic')");
  await run("INSERT INTO wpu_auth_emails(account_id,email_normalized,verified_at) VALUES('a','synthetic@example.test','2026-01-01')");
  await run("INSERT INTO wpu_organisations(id,name,status) VALUES('org','Fictional','verified')");
  await run("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES('role','a','organiser','organisation','org')");
  const created=await createProgrammeDraft('a','org','Fictional community',metazoneTemplate());
  assert.equal(created.status,'ready');
  const programme=created.programme.id;
  const setup={timezone:'Asia/Shanghai',start:'2027-01-01',end:'2027-06-30',weeklyDay:6,monthlyDay:31,championshipDate:'2027-06-30'};
  const results=await Promise.all([createSeasonDraft('a',programme,1,setup),createSeasonDraft('a',programme,1,setup)]);
  assert.equal(results.filter(x=>x.status==='ready').length,1);
  assert.equal(results.filter(x=>x.status==='invalid').length,1);
  const season=results.find(x=>x.status==='ready').season;
  const policy=metazoneTemplate();policy.version=2;policy.levels.weekly.win=8;
  assert.equal((await reviseProgrammePolicy('a',programme,1,'Fictional community',policy)).status,'ready');
  assert.equal((await loadSeasonDraft('a',season)).preview.policy.levels.weekly.win,5);
  assert.equal((await run("SELECT count(*) n FROM wpu_community_reward_policy_editions"))[0].n,2);
  assert.equal((await run("SELECT count(*) n FROM wpu_studio_events"))[0].n,0);
 }finally{delete globalThis[key];await worker.dispose();}
});
