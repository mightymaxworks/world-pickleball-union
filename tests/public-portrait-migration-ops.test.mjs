import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewedStatements,schemaState,snapshotDigest} from '../scripts/wpu-public-portrait-migration.mjs';
const source=readFileSync(new URL('../database/wpu-public-portrait-v1.sql',import.meta.url),'utf8');
const expected=reviewedStatements(source);
const parents=['wpu_player_profiles','wpu_player_appearance_v2','wpu_persons','wpu_event_entries','wpu_studio_events','wpu_tournament_runs','wpu_private_team_editions'].map(name=>({name,type:'table'}));
const objects=[...expected].map(([name,sql])=>({name,sql,type:sql.startsWith('CREATE TABLE')?'table':sql.startsWith('CREATE INDEX')?'index':'trigger'}));
test('reviewed SQL SHA and five object definitions are pinned',()=>{assert.equal(expected.size,5);assert.throws(()=>reviewedStatements(source+'\n'),/changed/);});
test('guard rejects incomplete, divergent and missing parent schema',()=>{
 assert.equal(schemaState(parents,expected),'absent');
 assert.equal(schemaState([...parents,...objects],expected),'complete');
 assert.throws(()=>schemaState([...parents,objects[0]],expected),/Partially/);
 assert.throws(()=>schemaState([...parents,...objects.map((o,i)=>i===1?{...o,sql:o.sql+' EXTRA'}:o)],expected),/differs/);
 assert.throws(()=>schemaState(parents.slice(1),expected),/Missing prerequisite/);
});
test('protected digest ignores key order but detects changed records',()=>{
 assert.equal(snapshotDigest([[{a:1,b:2}]]),snapshotDigest([[{b:2,a:1}]]));
 assert.notEqual(snapshotDigest([[{a:1,b:2}]]),snapshotDigest([[{a:2,b:2}]]));
});
