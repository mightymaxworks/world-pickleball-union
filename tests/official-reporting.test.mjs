import {test} from "node:test";
import assert from "node:assert/strict";
import {matchInPlay,publicRun} from "../src/lib/tournaments/round-robin.ts";
import {divisionBookings,startRecoveryIssue} from "../src/lib/scheduling/shared-courts.ts";

const pending={id:"a",a:0,b:1,round:1,court:"Court 1",time:"10:00",
  startedAt:"2026-12-10T02:00:00Z",finishedAt:"2026-12-10T02:12:00Z",
  official:{account:"secret-account",assignedBy:"secret-organiser",name:"Official"},
  officialReport:{id:"private-receipt",outcome:{kind:"score",a:11,b:4},name:"Official",at:"2026-12-10T02:14:00Z"},
  officialNote:"private review note",officialFlag:{kind:"call-desk",at:"2026-12-10T02:05:00Z"}};
test("release is independent of verification and public standings never use the report",()=>{
  const state={checkedIn:[],pairs:[{id:"a",label:"A"},{id:"b",label:"B"}],matches:[pending],courtMinutes:{play:15}};
  assert.equal(matchInPlay(pending),false);
  const [booking]=divisionBookings("division","2026-12-10",state,new Map([["a",["one"]],["b",["two"]]]));
  assert.equal(booking.status,"complete");
  assert.match(startRecoveryIssue({...booking,id:"b",players:["one"],rest:7,status:"scheduled"},[booking],"2026-12-10T02:18:00Z"),/02:19/);
  assert.equal(startRecoveryIssue({...booking,id:"b",players:["three"],status:"scheduled"},[booking],"2026-12-10T02:12:01Z"),undefined);
  const snapshot=publicRun(state);
  assert.equal(snapshot.matches[0].outcome,undefined);
  assert.doesNotMatch(JSON.stringify(snapshot),/secret-account|private-receipt|private review note|call-desk/);
  assert.ok(snapshot.standings.every(row=>row.wins===0));
});
