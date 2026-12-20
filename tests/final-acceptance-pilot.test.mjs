import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {finalAcceptanceDraftId,isManagedPilotEvent,isAcceptanceEvent,isTeamAcceptanceEvent,isTournamentTestEvent,pilotEventId,pilotEventSQL} from "../src/lib/events/tournament-test-event.ts";

const manshi="6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7";
const harbour="efe4f8c4-dbef-4cef-9dcb-8b04e924d732";
const ordinary="598b1767-c47b-4f64-bf28-c340c46f6bf9";
const generated=pilotEventId("7ef2d2fa-31fc-4e85-afe4-52e80ff49420");

test("the existing acceptance draft is permanently isolated without changing protected or other event IDs",()=>{
  assert.equal(finalAcceptanceDraftId,"598b1767-c47b-4f64-bf28-c340c46f6bf8");
  for(const id of [finalAcceptanceDraftId,generated]){
    assert.equal(isManagedPilotEvent(id),true);
    assert.equal(isAcceptanceEvent(id),true);
    assert.equal(isTeamAcceptanceEvent(id),true);
  }
  for(const id of [manshi,harbour,ordinary,"",finalAcceptanceDraftId+"x"]){
    assert.equal(isManagedPilotEvent(id),false);
  }
  assert.equal(isTournamentTestEvent(finalAcceptanceDraftId),false,"not Harbour-specific seed access");
});

test("SQL classification matches TypeScript and NOT cannot leak the existing acceptance event",()=>{
  const db=new DatabaseSync(":memory:");
  try{
    db.exec("CREATE TABLE events(id TEXT PRIMARY KEY, published INTEGER)");
    const insert=db.prepare("INSERT INTO events VALUES (?,?)");
    for(const id of [finalAcceptanceDraftId,generated,manshi,harbour,ordinary])insert.run(id,1);
    const matches=db.prepare(`SELECT id FROM events e WHERE published=1 AND ${pilotEventSQL("e.id")} ORDER BY id`).all().map(row=>row.id);
    assert.deepEqual(matches,[finalAcceptanceDraftId,generated].sort());
    const real=db.prepare(`SELECT id FROM events e WHERE published=1 AND NOT ${pilotEventSQL("e.id")} ORDER BY id`).all().map(row=>row.id);
    assert.deepEqual(real,[manshi,harbour,ordinary].sort());
    db.prepare("UPDATE events SET published=0 WHERE id=?").run(finalAcceptanceDraftId);
    assert.deepEqual(db.prepare(`SELECT id FROM events e WHERE published=1 AND ${pilotEventSQL("e.id")}`).all().map(row=>row.id),[generated]);
  }finally{db.close();}
});
