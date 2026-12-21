import assert from "node:assert/strict";
import {test} from "node:test";
import {generateRotationalDoubles} from "../src/lib/tournaments/rotational-doubles.ts";
import {calculateRotationStandings} from "../src/lib/tournaments/rotation-standings.ts";
const players=["A","B","C","D","E","F","G","H"];
const rounds=[
 {number:1,matches:[{court:1,sideA:["A","B"],sideB:["C","D"]}],resting:["E","F","G","H"]},
 {number:2,matches:[{court:1,sideA:["A","E"],sideB:["F","G"]}],resting:["B","C","D","H"]},
 {number:3,matches:[{court:1,sideA:["B","H"],sideB:["E","F"]}],resting:["A","C","D","G"]}
];
const score=(r,games)=>({round:r.number,sideA:r.matches[0].sideA,sideB:r.matches[0].sideB,games});
test("individual standings award both teammates personal wins and count every game point",()=>{
 const scores=[score(rounds[0],[[11,9],[7,11],[11,5]]),score(rounds[1],[[5,11]])];
 const r=calculateRotationStandings(players,1,rounds,scores);
 assert.equal(r.status,"ready");assert.equal(r.scoredMatches,2);assert.equal(r.totalMatches,3);
 const player=id=>r.standings.find(x=>x.player===id);
 assert.deepEqual(player("A"),{player:"A",rank:4,played:2,wins:1,losses:1,gamesFor:2,gamesAgainst:2,pointsFor:34,pointsAgainst:36,pointDifference:-2});
 assert.equal(player("B").wins,1);assert.equal(player("B").rank,3);
 assert.equal(player("F").rank,1);assert.equal(player("G").rank,1);assert.equal(player("H").rank,null);
 const wins=calculateRotationStandings(players,1,rounds,scores,["wins"]);
 assert.equal(wins.standings.find(x=>x.player==="A").rank,1);
 assert.equal(r.standings.reduce((s,p)=>s+p.wins,0),4);
 assert.equal(r.standings.reduce((s,p)=>s+p.pointsFor,0),r.standings.reduce((s,p)=>s+p.pointsAgainst,0));
});
test("corrections derive from the latest confirmed scores; court move and within-side reorder preserve identity",()=>{
 const original=score(rounds[0],[[11,8]]);
 const corrected={...original,sideA:["B","A"],games:[[8,11]]};
 const moved=structuredClone(rounds);moved[0].matches[0].court=2;
 const old=calculateRotationStandings(players,2,rounds,[original]),fresh=calculateRotationStandings(players,2,moved,[corrected]);
 assert.equal(old.standings.find(x=>x.player==="A").wins,1);assert.equal(fresh.standings.find(x=>x.player==="A").wins,0);
 assert.equal(fresh.standings.find(x=>x.player==="C").rank,1);
});
test("reject duplicate, unrecognised, tied or malformed scores and repeated partnership schedule",()=>{
 const valid=score(rounds[0],[[11,0]]);
 for(const scores of [[valid,valid],[{...valid,round:99}],[{...valid,sideA:["A","C"]}],[{...valid,games:[[11,11]]}],[{...valid,games:[[11,1],[0,11]]}],[{...valid,games:[[11,-1]]}]])
   assert.equal(calculateRotationStandings(players,1,rounds,scores).status,"invalid");
 assert.equal(calculateRotationStandings(players,1,rounds,[],["wins","wins"]).status,"invalid");
 const bad=structuredClone(rounds);bad[1]={...bad[0],number:2};
 assert.equal(calculateRotationStandings(players,1,bad,[]).status,"invalid");
});
test("12 players / 3 courts / six rounds produce 18 results and 6 personal matches each",()=>{
 const roster=Array.from({length:12},(_,i)=>"p"+i),s=generateRotationalDoubles({players:roster,courts:3,rounds:6});
 assert.equal(s.status,"ready");
 const scores=s.rounds.flatMap(r=>r.matches.map(m=>({round:r.number,sideA:m.sideA,sideB:m.sideB,games:[[11,8]]})));
 const result=calculateRotationStandings(roster,3,s.rounds,scores);
 assert.equal(result.status,"ready");assert.equal(result.scoredMatches,18);assert.ok(result.standings.every(r=>r.played===6));assert.equal(result.standings.reduce((s,p)=>s+p.wins,0),36);
});
