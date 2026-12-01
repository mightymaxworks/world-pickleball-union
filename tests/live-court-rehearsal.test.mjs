import assert from "node:assert/strict";
import {test} from "node:test";
import {checkCourtBatch,checkCourtEdit,readCourtBatch,rehearsalCourtBatch} from "../src/lib/tournaments/court-board.ts";

const state={
 checkedIn:[],
 pairs:Array.from({length:8},(_,i)=>({id:String(i),label:"Pair "+i})),
 courtMinutes:{play:20},
 matches:[
  {id:"a",round:1,a:0,b:1,court:"Court 1",time:"09:00",outcome:{kind:"score",a:11,b:5}},
  {id:"b",round:1,a:2,b:3,court:"Court 2",time:"09:15",startedAt:"2026-12-01T01:15:00Z"},
  {id:"c",round:1,a:4,b:5,court:"Court 1",time:"09:30"},
  {id:"d",round:1,a:6,b:7,court:"Court 2",time:"09:45"},
 ],
};
const day="2026-12-01";
const context={day,division:"demo",plan:{
 id:"plan",name:"Court plan",days:[day],courts:[{id:"1",name:"Court 1"},{id:"2",name:"Court 2"}],
 windows:[{date:day,court:"1",start:540,end:720},{date:day,court:"2",start:540,end:720}],
 bookings:[{id:"blocked",date:day,court:"2",start:660,minutes:30,name:"Reserved"}],
 rules:[],placements:[],timing:{minutes:20,rest:10},
}};
const at=(match,court,time)=>({match,court,time});

test("a court copy and its atomic live batch change only the final schedule, keeping completed and in-play fixtures immutable",()=>{
 for(const match of ["a","b"]){
  assert.equal(checkCourtEdit(state,{...at(match,"Court 2","10:45"),shiftLater:false},context).ok,false);
  assert.equal(checkCourtBatch(state,{slots:[at(match,"Court 2","10:45")]},context).ok,false);
 }
 const draft=checkCourtEdit(state,{...at("c","Court 1","10:30"),shiftLater:false},context);
 assert.equal(draft.ok,true);
 const batch=rehearsalCourtBatch(state,{...state,matches:draft.matches});
 assert.deepEqual(batch.slots,[at("c","Court 1","10:30")]);
 assert.equal(state.matches[2].time,"09:30");
 const result=checkCourtBatch(state,{slots:[at("d","Court 1","09:30"),at("c","Court 2","09:45")]},context);
 assert.equal(result.ok,true,"A final batch can swap two occupied slots without a partial write.");
 assert.deepEqual(result.matches.slice(0,2),state.matches.slice(0,2));
 assert.deepEqual(result.matches.slice(2).map(m=>[m.court,m.time]),[["Court 2","09:45"],["Court 1","09:30"]]);
 assert.equal(readCourtBatch({slots:[at("c","Court 1","10:00"),at("c","Court 2","10:05")]}),null);
 assert.equal(readCourtBatch({slots:[at("c","Court 1","36:00")]}),null);
});

test("a staged batch is checked against the latest reservations, peer players, and feeder order",()=>{
 assert.match(checkCourtBatch(state,{slots:[at("c","Court 2","11:05")]},context).error,/closed or reserved/);
 const peer={name:"Mixed doubles",state:{pairs:[{id:"peer-pair",label:""}],checkedIn:[],courtMinutes:{play:20},
  matches:[{id:"peer",round:1,a:0,b:1,time:"10:00",court:"Court 2"}]}};
 const peers={...context,peers:[peer],players:new Map([["4",["same player"]],["peer-pair",["same player"]]])};
 assert.match(checkCourtBatch(state,{slots:[at("c","Court 1","10:25")]},peers).error,/needs more rest/);
 assert.match(checkCourtBatch(state,{slots:[at("d","Court 2","10:05")]},peers).error,/occupied/);
 const knockout={...state,courtMinutes:{play:20,knockout:20},matches:[...state.matches,
  {id:"k1",stage:"knockout",round:1,a:0,b:1,court:"Court 1",time:"10:20"},
  {id:"k2",stage:"knockout",round:2,a:-1,b:-1,court:"Court 1",time:"11:30"}]};
 assert.match(checkCourtBatch(knockout,{slots:[at("k2","Court 2","10:30")]},context).error,/rounds in order/);
});
