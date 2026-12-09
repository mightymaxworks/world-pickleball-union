import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { participantOverlap, passportSource, unknownImported } from "../src/lib/scheduling/participant-overlap.ts";
import { sharedCourtIssue, startRecoveryIssue } from "../src/lib/scheduling/shared-courts.ts";

test("entry-method guard moves from the whole event to its individual divisions",()=>{
  const db=new DatabaseSync(":memory:");
  try{
    db.exec(`CREATE TABLE wpu_event_external_rosters(event_id TEXT,division_id TEXT);
      CREATE TABLE wpu_event_registration(event_id TEXT,division_id TEXT,closes_at INTEGER,PRIMARY KEY(event_id,division_id));
      CREATE TRIGGER wpu_external_roster_no_mixed_registration BEFORE INSERT ON wpu_event_registration
      WHEN EXISTS(SELECT 1 FROM wpu_event_external_rosters x WHERE x.event_id=NEW.event_id)
      BEGIN SELECT RAISE(ABORT,'event uses external rosters'); END;
      INSERT INTO wpu_event_external_rosters VALUES ('e','imported');`);
    assert.throws(()=>db.exec("INSERT INTO wpu_event_registration VALUES ('e','passport',1)"),/event uses/);
    db.exec(readFileSync(new URL("../database/wpu-mixed-division-entry-v1.sql",import.meta.url),"utf8"));
    db.exec("INSERT INTO wpu_event_registration VALUES ('e','passport',1)");
    assert.throws(()=>db.exec("INSERT INTO wpu_event_registration VALUES ('e','imported',1)"),/division uses/);
    db.exec("INSERT INTO wpu_event_registration VALUES ('e','imported',0)");
    assert.throws(()=>db.exec("UPDATE wpu_event_registration SET closes_at=1 WHERE division_id='imported'"),/division uses/);
  }finally{db.close();}
});

test("linked and unknown entrants block cross-source overlaps and rest without conflating distinct Passport players",()=>{
  const a={division:"registered",id:"a",date:"2026-12-12",court:"Court 1",start:540,minutes:15,rest:7,status:"scheduled",players:[passportSource,"person-a","person-b"]};
  const b={...a,division:"imported",id:"b",court:"Court 2",players:["external-id","person-a","person-c"]};
  assert.match(sharedCourtIssue([b],[a]),/player/);
  assert.match(sharedCourtIssue([{...b,start:561}],[a]),/rest/);
  assert.equal(sharedCourtIssue([{...b,start:562}],[a]),undefined);
  assert.equal(sharedCourtIssue([{...b,players:["ext","person-d"]}],[a]),undefined);
  const unlinked={...b,players:["ext",unknownImported]};
  assert.match(sharedCourtIssue([unlinked],[a]),/Unlinked organiser players/);
  assert.match(startRecoveryIssue(unlinked,[{...a,status:"playing"}],"2026-12-12T09:00:00Z"),/already in play/);
  assert.match(startRecoveryIssue(b,[{...a,status:"complete",finishedAt:"2026-12-12T09:15:00Z"}],"2026-12-12T09:21:00Z"),/rest/);
  assert.equal(participantOverlap([passportSource,"a"],[passportSource,"b"]),false);
  assert.equal(participantOverlap([unknownImported,"ext-a"],[unknownImported,"ext-b"]),false);
});
