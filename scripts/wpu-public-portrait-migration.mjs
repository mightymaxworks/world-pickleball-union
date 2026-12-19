import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const account = '272e43c2bbdaba1e9dec009aef6dc41d';
const productionId = 'f245a594-0932-41b9-b255-aeaa1300b639';
const database = 'wpu-supporters';
const expectedSha = '90f7f42ce387990809b2065343ee9e7ffbb8981f4285f435e70040f99e1bc8f1';
const filename = '0001_wpu_public_portrait_v1.sql';
const tracking = 'wpu_public_portrait_migrations';
const protectedIds = ['6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7', 'efe4f8c4-dbef-4cef-9dcb-8b04e924d732'];
const inEvents = `(${protectedIds.map(id=>`'${id}'`).join(',')})`;
const parents = ['wpu_player_profiles','wpu_player_appearance_v2','wpu_persons','wpu_event_entries','wpu_studio_events','wpu_tournament_runs','wpu_private_team_editions'];
const objects = new Map([
  ['wpu_public_portrait_consent','table'], ['wpu_verified_entrant_portrait_slots','table'],
  ['idx_wpu_verified_portrait_person','index'], ['wpu_verified_portrait_on_insert','trigger'], ['wpu_verified_portrait_on_publish','trigger'],
]);
const hash = data => createHash('sha256').update(data).digest('hex');
const normalize = value => value.trim().replace(/\bIF NOT EXISTS\b\s*/i,'').replace(/\s+/g,' ').replace(/;$/,'').trim();
export function reviewedStatements(source) {
  if(hash(source)!==expectedSha) throw new Error('Reviewed migration SQL changed; stop and review the new content.');
  const definitions=source.replace(/^\s*--.*$/gm,'').trim().split(/\n(?=CREATE (?:TABLE|INDEX|TRIGGER) )/);
  const result=new Map();
  for(const statement of definitions) {
    const match=statement.match(/^CREATE (TABLE|INDEX|TRIGGER) IF NOT EXISTS (\w+)/i);
    if(!match||objects.get(match[2])!==match[1].toLowerCase()||result.has(match[2]))throw new Error('Unexpected schema definition.');
    result.set(match[2],normalize(statement));
  }
  if(result.size!==objects.size)throw new Error('Incomplete reviewed migration.');
  return result;
}
export function schemaState(rows, expected) {
  const byName=new Map(rows.map(r=>[r.name,r]));
  for(const name of parents)if(byName.get(name)?.type!=='table')throw new Error(`Missing prerequisite table: ${name}`);
  const present=[...objects].filter(([name])=>byName.has(name));
  if(!present.length)return 'absent';
  if(present.length!==objects.size)throw new Error('Partially installed portrait schema; manual review required before any writes.');
  for(const [name,type] of present)if(byName.get(name).type!==type||normalize(byName.get(name).sql??'')!==expected.get(name))throw new Error(`Existing schema differs from review: ${name}`);
  return 'complete';
}
const schemaQuery=`SELECT name,type,sql FROM sqlite_master WHERE name IN (${[...parents,...objects.keys()].map(n=>`'${n}'`).join(',')}) ORDER BY name`;
function stableRows(rows) {return rows.map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))));}
export function snapshotDigest(snapshot) {return hash(JSON.stringify(snapshot.map(stableRows)));}
function assertSnapshot(before, after) {if(snapshotDigest(before)!==snapshotDigest(after))throw new Error('Protected tournament snapshot changed while migration ran. Do not restore automatically; investigate concurrent changes.');}
function snapshot(query) {
  const events=query(`SELECT * FROM wpu_studio_events WHERE id IN ${inEvents} ORDER BY id`);
  if(events.length!==2||protectedIds.some(id=>!events.some(e=>e.id===id)))throw new Error('Protected events are not both present; refusing migration.');
  const runs=query(`SELECT * FROM wpu_tournament_runs WHERE event_id IN ${inEvents} ORDER BY event_id,division_id`);
  if(protectedIds.some(id=>!runs.some(r=>r.event_id===id)))throw new Error('Protected tournament runs missing; refusing migration.');
  const teams=query(`SELECT t.* FROM wpu_private_team_editions t WHERE t.event_id IN ${inEvents} AND t.revision=(SELECT max(revision) FROM wpu_private_team_editions WHERE event_id=t.event_id) ORDER BY event_id,revision`);
  const counts=query(`SELECT event_id,count(*) AS editions FROM wpu_private_team_editions WHERE event_id IN ${inEvents} GROUP BY event_id ORDER BY event_id`);
  return [events,runs,teams,counts];
}
const fixture=`CREATE TABLE wpu_player_profiles(person_id TEXT PRIMARY KEY);\nCREATE TABLE wpu_player_appearance_v2(person_id TEXT PRIMARY KEY);\nCREATE TABLE wpu_persons(id TEXT PRIMARY KEY,display_name TEXT NOT NULL);\nCREATE TABLE wpu_event_entries(id TEXT PRIMARY KEY,event_id TEXT,division_id TEXT,status TEXT,lead_id TEXT,partner_id TEXT);\nCREATE TABLE wpu_studio_events(id TEXT PRIMARY KEY,revision INTEGER,published_revision INTEGER);\nCREATE TABLE wpu_tournament_runs(event_id TEXT,division_id TEXT,revision INTEGER,public_revision INTEGER,action TEXT,state_json TEXT,public_json TEXT,PRIMARY KEY(event_id,division_id));\nCREATE TABLE wpu_private_team_editions(event_id TEXT,revision INTEGER, state_json TEXT,PRIMARY KEY(event_id,revision));\n${protectedIds.map(id=>`INSERT INTO wpu_studio_events VALUES('${id}',1,1); INSERT INTO wpu_tournament_runs VALUES('${id}','d',1,1,'publish','{"pairs":[]}','{"pairs":[]}');`).join('\n')}\nINSERT INTO wpu_private_team_editions VALUES('${protectedIds[1]}',1,'{}');`;
export function main(mode) {
  const local=mode==='local-test';
  if(!['local-test','preflight','apply'].includes(mode)) throw new Error('Choose local-test, preflight, or apply.');
  if(!local&&(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.CLOUDFLARE_ACCOUNT_ID!==account||!process.env.CLOUDFLARE_API_TOKEN))throw new Error('Remote migration requires approved main-branch manual Actions run with the existing account authorization.');
  if(!local&&mode==='apply'&&process.env.WPU_PORTRAIT_CONFIRM!=='ACTIVATE PUBLIC PORTRAITS')throw new Error('Explicit migration confirmation missing.');
  const root=resolve('.'), source=readFileSync(join(root,'database/wpu-public-portrait-v1.sql'),'utf8');
  const expected=reviewedStatements(source);
  const temp=mkdtempSync(join(root,'.wpu-portrait-migration-'));
  try {
    const dir=join(temp,'migrations');mkdirSync(dir);writeFileSync(join(dir,filename),source);
    const config=join(temp,'wrangler.json');
    writeFileSync(config,JSON.stringify({name:'wpu-public-portrait-migration',compatibility_date:'2026-11-18',...(local?{}:{account_id:account}),d1_databases:[{binding:'WPU_DB',database_name:database,database_id:local?'00000000-0000-4000-8000-000000000001':productionId,migrations_dir:'migrations',migrations_table:tracking}]}));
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
    if(local){const f=join(temp,'fixture.sql');writeFileSync(f,fixture);call('execute',[...flag,'--file',f,'--json']);}
    const before=snapshot(query), state=schemaState(query(schemaQuery),expected);
    console.log(`Prerequisites and protected snapshots verified; portrait schema ${state}.`);
    if(!local) {const output=call('time-travel info');const bookmark=output.match(/\b[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{32}\b/i)?.[0];if(!bookmark)throw new Error('Time Travel bookmark could not be verified.');console.log('Current D1 Time Travel bookmark: '+bookmark);}
    if(mode==='preflight'){console.log('Read-only preflight complete. No schema migration applied.');return;}
    if(state==='absent') {call('migrations apply',flag);console.log('Isolated numbered migration applied via Wrangler.');}
    assert.equal(schemaState(query(schemaQuery),expected),'complete','Expected all five reviewed schema objects.');
    assertSnapshot(before,snapshot(query));
    const counts=query('SELECT (SELECT count(*) FROM wpu_public_portrait_consent) AS consents,(SELECT count(*) FROM wpu_verified_entrant_portrait_slots) AS slots');
    if(local){assert.deepEqual(counts,[{consents:0,slots:0}]);call('migrations apply',flag);assertSnapshot(before,snapshot(query));assert.equal(schemaState(query(schemaQuery),expected),'complete');console.log('Local Wrangler migration and replay verified.');}
    else console.log('Migration schema verified. Protected event, run and sampled team edition rows unchanged. No sporting changes made by this workflow.');
  } finally {rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main(process.argv[2]);}catch(e){console.error(e?.message??'Migration failed.');process.exitCode=1;}}
