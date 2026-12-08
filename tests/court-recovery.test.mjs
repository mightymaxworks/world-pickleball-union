import assert from "node:assert/strict";
import test from "node:test";
import { moveRecoveryIssue, startRecoveryIssue } from "../src/lib/scheduling/shared-courts.ts";

const booking=(changes)=>({id:"one",division:"singles",date:"2026-12-08",court:"Court 1",start:570,minutes:20,
  rest:15,players:["player"],status:"scheduled",...changes});

test("active overruns hold their court and players, without blocking unrelated matches",()=>{
  const inPlay=booking({status:"playing"});
  const target=booking({division:"teams",players:["other"]});
  assert.match(startRecoveryIssue(target,[inPlay],"2026-12-08T10:00:00Z"),/already has a match in play/);
  assert.match(startRecoveryIssue({...target,court:"Court 2",players:["player"]},[inPlay],"2026-12-08T10:00:00Z"),/player is already in play/);
  assert.equal(startRecoveryIssue({...target,court:"Court 2"},[inPlay],"2026-12-08T10:00:00Z"),undefined);
});

test("rest starts at the recorded finish, uses the stricter rule and expires at the exact instant",()=>{
  const finished=booking({status:"complete",rest:25,finishedAt:"2026-12-08T01:42:30Z"});
  const target=booking({division:"teams",court:"Court 2"});
  assert.match(startRecoveryIssue(target,[finished],"2026-12-08T02:07:29Z"),/02:07:30/);
  assert.equal(startRecoveryIssue(target,[finished],"2026-12-08T02:07:30Z"),undefined);
  assert.equal(startRecoveryIssue(target,[{...finished,finishedAt:undefined}],"2026-12-08T01:42:30Z"),undefined);
});

test("move preview checks actual rest in venue-local time across midnight",()=>{
  const finished=booking({status:"complete",finishedAt:"2026-12-08T15:59:10Z"});
  const target=booking({division:"teams",date:"2026-12-09",start:14});
  assert.match(moveRecoveryIssue([target],[finished],"Asia/Hong_Kong"),/shorten/);
  assert.equal(moveRecoveryIssue([{...target,start:15}],[finished],"Asia/Hong_Kong"),undefined);
});
