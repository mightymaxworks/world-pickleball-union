import {test} from "node:test";
import assert from "node:assert/strict";
import {replayRallies} from "../src/lib/tournaments/rally-score.ts";
const game={type:"game",serve:"a",a:0,b:1};
const rally=winner=>({type:"rally",winner});
const replay=(...events)=>replayRallies({doubles:true,bestOf:1},[game,...events]);

test("doubles opening exception, positioning, second server and side out",()=>{
  assert.deepEqual(replay().server,{side:"a",player:0,number:2,position:"right"});
  assert.deepEqual(replay(rally("a")).server,{side:"a",player:0,number:2,position:"left"});
  assert.deepEqual(replay(rally("a"),rally("b")).server,{side:"b",player:1,number:1,position:"right"});
  assert.deepEqual(replay(rally("b"),rally("a")).server,{side:"b",player:0,number:2,position:"left"});
  assert.deepEqual(replay(rally("b"),rally("a"),rally("a")).score,[0,0]);
});
test("deuce, undo of the winning rally and invalid after the game",()=>{
  const points=Array.from({length:10},()=>rally("a"));
  const b=Array.from({length:10},()=>rally("b"));
  const sequence=[...points,rally("b"),...b,rally("a"),rally("a"),rally("a"),rally("a")];
  assert.equal(replay(...sequence.slice(0,-1)).complete,false);
  assert.deepEqual(replay(...sequence).games,[[12,10]]);
  assert.equal(replay(...sequence,{type:"undo"}).complete,false);
  assert.equal(replay(...sequence,rally("a")),null);
});
test("singles service switches after a lost rally and best of three needs two games",()=>{
  const rule={doubles:false,bestOf:3};
  assert.deepEqual(replayRallies(rule,[game,rally("b")]).server,{side:"b",player:0,number:1,position:"right"});
  const win=Array.from({length:11},()=>rally("a"));
  assert.equal(replayRallies(rule,[game,...win]).complete,false);
  assert.deepEqual(replayRallies(rule,[game,...win,game,...win]).games,[[11,0],[11,0]]);
  assert.equal(replayRallies(rule,[game,...win,game,...win]).complete,true);
});
