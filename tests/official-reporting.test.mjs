import {test} from "node:test";
import assert from "node:assert/strict";
import {matchInPlay,parseOutcome,publicRun} from "../src/lib/tournaments/round-robin.ts";
import {replayRallies} from "../src/lib/tournaments/rally-score.ts";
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


test("rally scoring and manual scores share custom cap and best-of-five rules",()=>{
  const rules={mode:"rally",target:15,margin:2,cap:16,start:[0,0]};
  const events=[{type:"game",serve:"a",a:0,b:0},{type:"rally",winner:"b"}];
  assert.deepEqual(replayRallies({doubles:true,bestOf:1,rules},events).score,[0,1]);
  assert.deepEqual(replayRallies({doubles:true,bestOf:1,rules},[...events,{type:"undo"}]).score,[0,0]);
  const points=(winner,n)=>Array.from({length:n},()=>({type:"rally",winner}));
  const deuce=[events[0],...Array.from({length:15},()=>[{type:"rally",winner:"a"},{type:"rally",winner:"b"}]).flat()];
  assert.equal(replayRallies({doubles:false,bestOf:1,rules},deuce).complete,false);
  assert.deepEqual(replayRallies({doubles:false,bestOf:1,rules},[...deuce,...points("b",1)]).games,[[15,16]]);
  assert.ok(parseOutcome({kind:"score",a:15,b:16},1,rules));
  assert.equal(parseOutcome({kind:"score",a:15,b:17},1,rules),null);
  const settings={mode:"rally",target:21,margin:2,start:[0,0]},setup=events[0];
  const bestOfFive=[setup,...points("a",21),setup,...points("b",21),setup,...points("a",21),setup,...points("a",21)];
  const board=replayRallies({doubles:false,bestOf:5,rules:settings},bestOfFive);
  assert.equal(board.complete,true);
  const outcome={kind:"series",games:board.games};
  assert.deepEqual(parseOutcome(outcome,5,settings),outcome);
  assert.equal(parseOutcome({...outcome,games:[...outcome.games,[21,0]]},5,settings),null);
});
