import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {reviewedStatements,schemaState,migrationFixture,snapshotDigest} from '../scripts/wpu-rotation-migration.mjs';
const read=name=>readFileSync(new URL('../database/'+name,import.meta.url),'utf8');
const review=reviewedStatements(read);
const schema=db=>db.prepare("SELECT name,type,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name").all();
test('reviewed rotation DDL: absent, complete, partial and drifted schemas',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(migrationFixture(review.legacy));
    assert.equal(schemaState(schema(db),review),'absent');
    const before=db.prepare('SELECT * FROM wpu_studio_events ORDER BY id').all();
    db.exec(review.source);
    assert.equal(schemaState(schema(db),review),'complete');
    assert.deepEqual(db.prepare('SELECT * FROM wpu_studio_events ORDER BY id').all(),before);
    db.exec('DROP TRIGGER wpu_rotation_mixed_programme_guard');
    assert.throws(()=>schemaState(schema(db),review),/Partial rotation schema/);
    db.exec(review.source);
    db.exec('DROP TRIGGER wpu_external_roster_attach; CREATE TRIGGER wpu_external_roster_attach AFTER INSERT ON wpu_event_external_rosters BEGIN SELECT 1; END;');
    assert.throws(()=>schemaState(schema(db),review),/Schema differs/);
  }finally{db.close();}
});
test('unknown SQL and unreviewed legacy trigger are rejected',()=>{
  assert.throws(()=>reviewedStatements(name=>read(name)+(name==='wpu-rotation-draft-v1.sql'?'\n-- drift':'')),/Unreviewed SQL/);
  assert.throws(()=>reviewedStatements(name=>read(name)+(name==='wpu-private-roster-v1.sql'?'\n-- drift':'')),/Unreviewed private roster/);
});
test('protected row digest is stable for object order, not changed values',()=>{
  assert.equal(snapshotDigest([[{b:2,a:1}]]),snapshotDigest([[{a:1,b:2}]]));
  assert.notEqual(snapshotDigest([[{a:1}]]),snapshotDigest([[{a:2}]]));
});
