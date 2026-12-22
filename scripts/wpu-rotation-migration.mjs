import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const account = '272e43c2bbdaba1e9dec009aef6dc41d';
const productionId = 'f245a594-0932-41b9-b255-aeaa1300b639';
const database = 'wpu-supporters';
const filename = '0001_wpu_rotation_programme_v1.sql';
const tracking = 'wpu_rotation_migrations';
const protectedIds = ['6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7', 'efe4f8c4-dbef-4cef-9dcb-8b04e924d732'];
const inEvents = `(${protectedIds.map(id=>`'${id}'`).join(',')})`;
const sources = new Map([
  ['wpu-rotation-draft-v1.sql','e47074bd55fbbde5ee47a138875eb0fdb969970d8b71c74d16ca39a93d995c5a'],
  ['wpu-rotation-publication-v1.sql','7efc346ef0a92b82a769b7aa59b93579dbaeddff4f8bd5c6bbb23e65ae5f07e7'],
  ['wpu-rotation-division-publication-v1.sql','991821fd0d58aeffb2aeaa21c4bb2eabbbfe906b8e4595bc96f307e49e5e4ea2'],
  ['wpu-rotation-mixed-programme-v1.sql','c3601ba35be6106f0077c1033dde8ca4de4972a703493fe99b90f70c6c15f7a3'],
]);
const oldRosterHash='d400becb9fc71f8c48fb8dfca46aba837a3c15fbb6a3ef41edce0d08aac01a11';
const replacements=new Set(['wpu_external_roster_attach','wpu_private_roster_attach_on_publish']);
const parents=['wpu_accounts','wpu_auth_emails','wpu_organisations','wpu_role_assignments','wpu_studio_events','wpu_studio_event_archives','wpu_studio_event_audit','wpu_event_external_rosters','wpu_event_registration','wpu_event_entries','wpu_tournament_runs','wpu_tournament_run_audit','wpu_private_team_editions','wpu_event_schedule_drafts','wpu_event_closeouts'];
const hash = data => createHash('sha256').update(data).digest('hex');
const normalize = value => value.trim().replace(/\bIF NOT EXISTS\b\s*/i,'').replace(/\s+/g,' ').replace(/;$/,'').trim();
// Sources are hash-pinned, and only their complete final DDL is accepted.
function definitions(source) {
  return source.replace(/^\s*--.*$/gm,'').trim().split(/\n(?=(?:CREATE|DROP) )/).map(s=>s.trim()).filter(Boolean);
}
export function reviewedStatements(read) {
  const expected=new Map(), legacy=new Map(), all=[];
  const old=read('wpu-private-roster-v1.sql');
  if(hash(old)!==oldRosterHash)throw new Error('Unreviewed private roster prerequisite.');
  for(const statement of definitions(old)){
    const name=statement.match(/^CREATE TRIGGER (\w+)/)?.[1];
    if(replacements.has(name))legacy.set(name,normalize(statement));
  }
  assert.equal(legacy.size,2);
  for(const [file,digest] of sources){
    const sql=read(file);if(hash(sql)!==digest)throw new Error('Unreviewed SQL: '+file);
    all.push(sql);
    for(const statement of definitions(sql)){
      const drop=statement.match(/^DROP TRIGGER IF EXISTS (\w+);$/);
      if(drop){if(!replacements.has(drop[1])&&drop[1]!=='wpu_rotation_reserved_event')throw new Error('Unknown trigger replacement.');expected.delete(drop[1]);continue;}
      const m=statement.match(/^CREATE (TABLE|TRIGGER|VIEW) (?:IF NOT EXISTS )?(\w+)/);
      if(!m||(!m[2].startsWith('wpu_rotation_')&&!replacements.has(m[2]))||expected.has(m[2]))throw new Error('Unexpected schema definition.');
      expected.set(m[2],{type:m[1].toLowerCase(),sql:normalize(statement)});
    }
  }
  return {expected,legacy,source:all.join('\n')};
}
export function schemaState(rows,{expected,legacy}) {
  const byName=new Map(rows.map(r=>[r.name,r]));
  for(const name of parents)if(byName.get(name)?.type!=='table')throw new Error('Missing prerequisite table: '+name);
  const fresh=[...expected.keys()].filter(n=>!replacements.has(n));
  const present=fresh.filter(n=>byName.has(n));
  if(present.length&&present.length!==fresh.length)throw new Error('Partial rotation schema; investigate, do not apply.');
  const complete=present.length===fresh.length;
  const wanted=complete?expected:new Map([...legacy].map(([name,sql])=>[name,{type:'trigger',sql}]));
  for(const [name,o] of wanted){const current=byName.get(name);if(current?.type!==o.type||normalize(current.sql??'')!==o.sql)throw new Error('Schema differs from reviewed definition: '+name);}
  for(const row of rows)if(row.name.startsWith('wpu_rotation_')&&!expected.has(row.name)&&row.name!==tracking)throw new Error('Unreviewed rotation object: '+row.name);
  return complete?'complete':'absent';
}
const schemaQuery=`SELECT name,type,sql FROM sqlite_master WHERE name IN (${[...parents,...replacements].map(n=>`'${n}'`).join(',')}) OR name LIKE 'wpu_rotation_%' ORDER BY name`;
function stableRows(rows) {return rows.map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))));}
export function snapshotDigest(snapshot) {return hash(JSON.stringify(snapshot.map(stableRows)));}
function assertSnapshot(before, after) {if(snapshotDigest(before)!==snapshotDigest(after))throw new Error('Protected tournament snapshot changed while migration ran. Do not restore automatically; investigate concurrent changes.');}
function snapshot(query) {
  const events=query(`SELECT * FROM wpu_studio_events WHERE id IN ${inEvents} ORDER BY id`);
  if(events.length!==2||protectedIds.some(id=>!events.some(e=>e.id===id)))throw new Error('Protected events missing.');
  const runs=query(`SELECT * FROM wpu_tournament_runs WHERE event_id IN ${inEvents} ORDER BY event_id,division_id`);
  if(protectedIds.some(id=>!runs.some(r=>r.event_id===id)))throw new Error('Protected tournament runs missing.');
  const related=[
    ['wpu_private_team_editions','event_id,revision'],['wpu_event_registration','event_id,division_id'],
    ['wpu_event_external_rosters','event_id,division_id'],['wpu_event_entries','event_id,id'],
    ['wpu_tournament_run_audit','event_id,division_id,revision'],['wpu_studio_event_audit','event_id,sequence'],
    ['wpu_studio_event_archives','event_id'],['wpu_event_schedule_drafts','event_id'],['wpu_event_closeouts','event_id,edition'],
  ];
  return [events,runs,...related.map(([table,order])=>query(`SELECT * FROM ${table} WHERE event_id IN ${inEvents} ORDER BY ${order}`))];
}
// A fictional local schema fixture with real pre-migration roster trigger definitions.
// Full sporting behaviour is covered separately by native D1/browser acceptance.
export function migrationFixture(legacy){
  return `CREATE TABLE wpu_accounts(id TEXT PRIMARY KEY);
CREATE TABLE wpu_auth_emails(account_id TEXT);
CREATE TABLE wpu_organisations(id TEXT PRIMARY KEY);
CREATE TABLE wpu_role_assignments(account_id TEXT);
CREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY,revision INTEGER,draft_json TEXT,published_json TEXT,published_revision INTEGER);
CREATE TABLE wpu_studio_event_archives(event_id TEXT PRIMARY KEY);
CREATE TABLE wpu_studio_event_audit(event_id TEXT,sequence INTEGER);
CREATE TABLE wpu_event_external_rosters(event_id TEXT,division_id TEXT,event_revision INTEGER,receipt TEXT,entries_json TEXT);
CREATE TABLE wpu_event_registration(event_id TEXT,division_id TEXT,division_name TEXT,kind TEXT,capacity INTEGER,closes_at INTEGER,fee_minor INTEGER,currency TEXT,terms TEXT,contact TEXT,division_json TEXT,event_date TEXT,venue TEXT,time_zone TEXT,paused INTEGER);
CREATE TABLE wpu_event_entries(event_id TEXT,id TEXT);
CREATE TABLE wpu_tournament_runs(event_id TEXT,division_id TEXT,revision INTEGER,state_json TEXT);
CREATE TABLE wpu_tournament_run_audit(event_id TEXT,division_id TEXT,revision INTEGER);
CREATE TABLE wpu_private_team_editions(event_id TEXT,revision INTEGER,state_json TEXT);
CREATE TABLE wpu_event_schedule_drafts(event_id TEXT PRIMARY KEY);
CREATE TABLE wpu_event_closeouts(event_id TEXT,edition INTEGER);
${[...legacy.values()].map(x=>x+';').join('\n')}
${protectedIds.map(id=>`INSERT INTO wpu_studio_events VALUES('${id}',1,'{}','{}',1); INSERT INTO wpu_tournament_runs VALUES('${id}','d',1,'{}'); INSERT INTO wpu_tournament_run_audit VALUES('${id}','d',1); INSERT INTO wpu_studio_event_audit VALUES('${id}',1); INSERT INTO wpu_event_registration(event_id,division_id,kind) VALUES('${id}','d','doubles'); INSERT INTO wpu_event_entries VALUES('${id}','synthetic');`).join('\n')}
INSERT INTO wpu_private_team_editions VALUES('${protectedIds[1]}',1,'{}');`;
}
export function main(mode) {
  const local=mode==='local-test';
  if(!['local-test','preflight','apply'].includes(mode)) throw new Error('Choose local-test, preflight, or apply.');
  if(!local&&(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.CLOUDFLARE_ACCOUNT_ID!==account||!process.env.CLOUDFLARE_API_TOKEN))throw new Error('Remote migration requires approved main-branch manual Actions run with the existing account authorization.');
  if(!local&&mode==='apply'&&process.env.WPU_ROTATION_CONFIRM!=='ACTIVATE ROTATION SCHEMA')throw new Error('Explicit migration confirmation missing.');
  const root=resolve('.');
  const review=reviewedStatements(file=>readFileSync(join(root,'database',file),'utf8'));
  const source=review.source;
  const temp=mkdtempSync(join(root,'.wpu-rotation-migration-'));
  try {
    const dir=join(temp,'migrations');mkdirSync(dir);writeFileSync(join(dir,filename),source);
    const config=join(temp,'wrangler.json');
    writeFileSync(config,JSON.stringify({name:'wpu-rotation-migration',compatibility_date:'2026-11-18',...(local?{}:{account_id:account}),d1_databases:[{binding:'WPU_DB',database_name:database,database_id:local?'00000000-0000-4000-8000-000000000001':productionId,migrations_dir:'migrations',migrations_table:tracking}]}));
    const flag=local?['--local','--persist-to',join(temp,'persist')]:['--remote'];
    const wrangler=join(root,'node_modules/.bin/wrangler');
    if(!existsSync(wrangler))throw new Error('Install the repository-pinned Wrangler with npm ci.');
    const call=(command,args=[])=>{
      const r=spawnSync(wrangler,['d1',...command.split(' '),database,'--config',config,...args],{encoding:'utf8',maxBuffer:32*1024*1024,env:{...process.env,WRANGLER_SEND_METRICS:'false'},timeout:120000});
      if(r.status!==0) {
        const message=(r.stderr??'')+' '+(r.stdout??'');
        const known=/authentication|not authorized|not authenticated|permission|forbidden|10000|10001/i.test(message)?' (authorization or permission error)':r.error?.code==='ETIMEDOUT'?' (timed out)':'';
        throw new Error(`Wrangler ${command} failed${known}; no raw query results or credentials logged.`);
      }
      return r.stdout||'';
    };
    const query=sql=>{
      const response=JSON.parse(call('execute',[...flag,'--json','--command',sql]));
      if(!Array.isArray(response)||response.length!==1||!response[0].success||!Array.isArray(response[0].results))throw new Error('Unexpected D1 query response.');
      return response[0].results;
    };
    if(local){const f=join(temp,'fixture.sql');writeFileSync(f,migrationFixture(review.legacy));call('execute',[...flag,'--file',f,'--json']);}
    const before=snapshot(query), state=schemaState(query(schemaQuery),review);
    console.log(`Prerequisites and protected snapshots verified; rotation schema ${state}.`);
    if(!local) {const output=call('time-travel info');const bookmark=output.match(/\b[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{32}\b/i)?.[0];if(!bookmark)throw new Error('Time Travel bookmark could not be verified.');console.log('Current D1 Time Travel bookmark: '+bookmark);}
    if(mode==='preflight'){console.log('Read-only preflight complete. No schema migration applied.');return;}
    if(state==='absent') {call('migrations apply',flag);console.log('Reviewed numbered migration applied via Wrangler.');}
    assert.equal(schemaState(query(schemaQuery),review),'complete','Expected all reviewed schema objects.');
    assertSnapshot(before,snapshot(query));
    if(local){
      const tables=[...review.expected].filter(([,v])=>v.type==='table').map(([name])=>name);
      for(const name of tables)assert.equal(query('SELECT count(*) AS n FROM '+name)[0].n,0);
      call('migrations apply',flag);
      assertSnapshot(before,snapshot(query));assert.equal(schemaState(query(schemaQuery),review),'complete');
      console.log('Local Wrangler migration and replay verified.');
    }else console.log('Rotation schema verified. Protected sporting, registration, roster, audit and team edition rows unchanged.');
  } finally {rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main(process.argv[2]);}catch(e){console.error(e?.message??'Migration failed.');process.exitCode=1;}}

