import {test} from "node:test";
import assert from "node:assert/strict";
import {parseRotationRoster} from "../src/lib/tournaments/rotation-roster.ts";
const make=()=>Array.from({length:12},(_,i)=>({id:"entry"+i,players:[{key:"player"+i,name:"Synthetic name "+i,details:{birthDate:"2000-01-01"}}]}));
const parse=(rows,cap=12)=>parseRotationRoster(JSON.stringify(rows),cap);
test("saved roster is individual, stable, and exposes only scheduling IDs",()=>{
 const rows=make();rows[0].players[0].passport={person:"person0",code:"private-code"};
 const r=parse(rows);assert.equal(r.players.length,12);assert.equal(r.digest.length,64);
 assert.deepEqual(r.players,parse([...rows].reverse()).players);
 assert.deepEqual(r.players[0],{id:"player0",source:"organiser",key:"player0",person:"person0"});
 assert.ok(!JSON.stringify(r).includes("Synthetic name"));assert.ok(!JSON.stringify(r).includes("private-code"));
 assert.ok(!JSON.stringify(r).includes("2000-01-01"));
});
test("duplicate linked identities, cross-alias keys, team entries, malformed or oversized rosters fail closed",()=>{
 const cases=[
  r=>r[1].players[0].key=r[0].players[0].key,
  r=>{for(const i of [0,1])r[i].players[0].passport={person:"same"};},
  r=>r[0].players[0].passport={person:r[1].players[0].key},
  r=>r[0].players.push({key:"extra"}),
  r=>r[0].players[0].key="@passport-entry",
  r=>r[0].players[0].fromPassport=true,
  r=>r[0].id=r[1].id,
 ];
 for(const mutate of cases){const r=make();mutate(r);assert.equal(parse(r),undefined);}
 assert.equal(parse(make(),8),undefined);assert.equal(parse(make().slice(0,3)),undefined);
 assert.equal(parseRotationRoster("not JSON",12),undefined);
});
