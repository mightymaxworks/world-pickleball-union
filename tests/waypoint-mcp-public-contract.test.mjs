import test from "node:test";
import assert from "node:assert/strict";
import {makeScheduleEnvelope,createFixtureReceiver,SOURCE,CONTRACT} from "../integrations/waypoint-mcp/public-schedule-fixture.mjs";
const fixture={eventRef:"fixture-00000001",revision:1,published:true,date:"2027-01-16",timezone:"Asia/Shanghai",matchCount:10,occurredAt:"2027-01-01T01:00:00.000Z"};
const grant={active:true,application:SOURCE.application,environment:SOURCE.environment,instanceId:SOURCE.instanceId,contract:CONTRACT.id,scopes:["events:publish","events:read"]};
test("development fixture only, bounded public metadata and deterministic retry ID, no PII",()=>{
 const e=makeScheduleEnvelope(fixture);
 assert.deepEqual(makeScheduleEnvelope(fixture),e);
 assert.equal(e.data.matchCount,10);
 for(const bad of [{...fixture,playerName:"private"},{...fixture,eventRef:"6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7"},{...fixture,date:"2027-02-30"},{...fixture,matchCount:10001},{...fixture,timezone:"unknown"},{...fixture,published:false}])assert.throws(()=>makeScheduleEnvelope(bad),/Invalid/);
 assert.doesNotMatch(JSON.stringify(e),/person|account|token|private|player/);
});
test("delivery retries, stale and conflicting revisions, wrong/app revoked access and withdrawal",()=>{
 const r=createFixtureReceiver(),e=makeScheduleEnvelope(fixture);
 assert.deepEqual(r.accept(e,{...grant,environment:"production"}),{status:"denied"});assert.equal(r.read(fixture.eventRef,{...grant,active:false}),null);
 assert.deepEqual(r.accept(e,grant),{status:"accepted"});assert.deepEqual(r.accept(e,grant),{status:"duplicate"});
 assert.deepEqual(r.accept(makeScheduleEnvelope({...fixture,matchCount:11}),grant),{status:"conflict"});
 const update=makeScheduleEnvelope({...fixture,revision:3,matchCount:12});
 assert.deepEqual(r.accept(update,grant),{status:"accepted"});
 assert.deepEqual(r.accept(makeScheduleEnvelope({...fixture,revision:2}),grant),{status:"stale"});
 assert.equal(r.read(fixture.eventRef,grant).data.matchCount,12);assert.equal(r.read(fixture.eventRef,{...grant,application:"travel"}),null);
 const withdrawal=makeScheduleEnvelope({eventRef:fixture.eventRef,revision:4,published:false,occurredAt:fixture.occurredAt});
 assert.deepEqual(r.accept(withdrawal,grant),{status:"accepted"});assert.equal(r.read(fixture.eventRef,grant),null);
 assert.throws(()=>r.accept({...update,data:{...update.data,matchCount:20}},grant),/Invalid/);
});
