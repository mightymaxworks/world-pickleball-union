import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {acceptanceRosterEnabled,externalRosterEnabled,singlesRunEnabled} from "../src/lib/tournaments/entrant.ts";
import {finalAcceptanceDraftId,firstEndToEndAcceptanceId,isAcceptanceEvent,isManagedPilotEvent,isTeamAcceptanceEvent,pilotEventId,pilotEventSQL} from "../src/lib/events/tournament-test-event.ts";

const ordinary="a92a811f-1ff2-470f-8c74-4fc252657fc1";
const manshi="6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7";
const harbour="efe4f8c4-dbef-4cef-9dcb-8b04e924d732";

test("new acceptance UUID is permanently isolated, including SQL consumers and archived fixture",()=>{
  const pilot=pilotEventId(ordinary);
  const ids=[firstEndToEndAcceptanceId,finalAcceptanceDraftId,pilot,ordinary,manshi,harbour];
  const expected=ids.slice(0,3);
  assert.deepEqual(ids.filter(isManagedPilotEvent),expected);
  assert.ok(isAcceptanceEvent(firstEndToEndAcceptanceId));
  assert.ok(isTeamAcceptanceEvent(firstEndToEndAcceptanceId));
  const db=new DatabaseSync(":memory:");
  try{
    db.exec("CREATE TABLE events(id TEXT NOT NULL)");
    const insert=db.prepare("INSERT INTO events VALUES(?)");
    ids.forEach(id=>insert.run(id));
    assert.deepEqual(db.prepare("SELECT id FROM events WHERE "+pilotEventSQL("id")+" ORDER BY rowid").all().map(r=>r.id),expected);
    assert.deepEqual(db.prepare("SELECT id FROM events WHERE NOT "+pilotEventSQL("id")+" ORDER BY rowid").all().map(r=>r.id),ids.slice(3));
  }finally{db.close();}
});

test("roster import is exact-fixture-only and never confers historic scheduling exemptions",()=>{
  const prior=process.env.WPU_EXTERNAL_ROSTER_EVENT_ID;
  try{
    process.env.WPU_EXTERNAL_ROSTER_EVENT_ID=manshi;
    assert.ok(acceptanceRosterEnabled(firstEndToEndAcceptanceId));
    assert.ok(singlesRunEnabled(firstEndToEndAcceptanceId));
    for(const id of [ordinary,manshi,harbour,finalAcceptanceDraftId,pilotEventId(ordinary)]){
      assert.equal(acceptanceRosterEnabled(id),false);
    }
    assert.equal(externalRosterEnabled(firstEndToEndAcceptanceId),false);
    assert.equal(externalRosterEnabled(manshi),true);
  }finally{
    if(prior===undefined)delete process.env.WPU_EXTERNAL_ROSTER_EVENT_ID;
    else process.env.WPU_EXTERNAL_ROSTER_EVENT_ID=prior;
  }
});
