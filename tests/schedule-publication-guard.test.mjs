import {test} from "node:test";
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {saveSchedule,loadSchedule} from '../src/lib/scheduling/service.ts';
import {initialSchedulePublication} from '../src/lib/scheduling/planner.ts';
test('ordinary schedule publication starts privately only before first publication',async t=>{
const db=new DatabaseSync(':memory:');t.after(()=>{db.close();delete globalThis[Symbol.for('__cloudflare-context__')];});globalThis[Symbol.for('__cloudflare-context__')]={env:{WPU_DB:{prepare:q=>({bind:(...params)=>({all:async()=>({results:db.prepare(q).all(...params)})})})}}};
for(const name of ['identity-foundation-v1','passwordless-auth-v1','passwordless-auth-v2','passwordless-auth-v3','event-studio-v1','event-sanction-v1','event-schedule-v1'])db.exec(readFileSync(new URL('../database/wpu-'+name+'.sql',import.meta.url),'utf8'));
db.exec("INSERT INTO wpu_organisations(id,name,status) VALUES('one','Host','verified'),('two','Other','verified')");
for(const [who,org] of [['host','one'],['other','two']]){
 db.prepare('INSERT INTO wpu_persons(id,display_name,birth_date,gender) VALUES(?,?,?,?)').run(who,who,'1990-05-12','male');
 db.prepare('INSERT INTO wpu_accounts(id,person_id,auth_subject) VALUES(?,?,?)').run(who,who,who);
 db.prepare('INSERT INTO wpu_auth_emails(email_normalized,account_id,verified_at) VALUES(?,?,?)').run(who+'@example.org',who,'2026-01-01');
 db.prepare("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) VALUES(?,?,'organiser','organisation',?)").run(who,who,org);
}
for(const id of ['new','legacy'])db.prepare("INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id) VALUES(?,'one',?,?,'host')").run(id,id,JSON.stringify({date:'2026-12-21'}));
const first=await loadSchedule('host','new'); assert.equal(first.neverPublished,true); assert.equal(await loadSchedule('other','new'),null);
const book={...first.book,publication:initialSchedulePublication(undefined,0,first.neverPublished,false)};
assert.equal((await saveSchedule('other','new',0,book,1,true)).status,'missing'); assert.deepEqual(await saveSchedule('host','new',0,book,1,true),{status:'ok',revision:1}); assert.equal((await loadSchedule('host','new')).book.publication.stage,'private');
db.exec("UPDATE wpu_studio_events SET published_json='{}',published_revision=1,published_at='2026-12-21' WHERE id='legacy'");
assert.equal((await loadSchedule('host','legacy')).neverPublished,false); assert.equal((await saveSchedule('host','legacy',0,book,1,true)).status,'stale');
db.exec("UPDATE wpu_studio_events SET published_json=NULL,published_revision=NULL,published_at=NULL WHERE id='legacy'");
assert.equal((await loadSchedule('host','legacy')).neverPublished,false); assert.equal((await saveSchedule('host','legacy',0,book,1,true)).status,'stale');
const legacy=await loadSchedule('host','legacy');assert.deepEqual(await saveSchedule('host','legacy',0,legacy.book,1),{status:'ok',revision:1});assert.equal((await loadSchedule('host','legacy')).book.publication,undefined);
});
