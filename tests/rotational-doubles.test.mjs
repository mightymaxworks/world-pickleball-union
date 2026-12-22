import {test} from "node:test";
import assert from "node:assert/strict";
import {generateRotationalDoubles,rotationScheduleIssue} from "../src/lib/tournaments/rotational-doubles.ts";
const players=n=>Array.from({length:n},(_,i)=>"p"+i);
function validate(n,courts,rounds,seed=42) {
  const input={players:players(n),courts,rounds,seed};
  const result=generateRotationalDoubles(input);
  assert.equal(result.status,"ready",result.reason);
  const partners=new Set(),opponents=new Map(),counts=new Map(input.players.map(p=>[p,0]));
  const key=(a,b)=>[a,b].sort().join(":");
  assert.equal(result.rounds.length,rounds);
  assert.equal(rotationScheduleIssue(input.players,courts,result.rounds),null);
  for(const round of result.rounds){
    const seen=new Set(),courtIds=new Set();
    assert.equal(round.matches.length,Math.min(courts,Math.floor(n/4)));
    for(const {sideA,sideB,court} of round.matches){
      assert.ok(!courtIds.has(court));courtIds.add(court);
      for(const pair of [sideA,sideB]){
        const k=key(...pair);assert.ok(!partners.has(k),"repeated partner "+k);partners.add(k);
        for(const id of pair){assert.ok(!seen.has(id));seen.add(id);counts.set(id,counts.get(id)+1);}
      }
      for(const a of sideA)for(const b of sideB){const k=key(a,b);opponents.set(k,(opponents.get(k)??0)+1);}
    }
    assert.deepEqual(new Set(round.resting),new Set(input.players.filter(p=>!seen.has(p))));
  }
  assert.deepEqual(result.appearances,Object.fromEntries(counts));
  assert.equal(result.appearanceSpread,Math.max(...counts.values())-Math.min(...counts.values()));
  assert.equal(result.opponentRepeats,[...opponents.values()].reduce((sum,x)=>sum+Math.max(0,x-1),0));
  assert.equal(result.maxOpponentMeetings,Math.max(...opponents.values()));
  assert.ok(Math.max(...counts.values())-Math.min(...counts.values())<=1,"appearance imbalance");
  return result;
}
test("12-player 3-court six rounds: no repeated partners, balanced appearances and reproducible",()=>{
  const r=validate(12,3,6);assert.equal(r.rounds.flatMap(x=>x.matches).length,18);assert.deepEqual(r,validate(12,3,6));
  assert.ok(r.maxOpponentMeetings<=3);
});
test("full fields can use every unique partnership",()=>{validate(4,1,3);validate(8,2,7);validate(12,3,11);validate(16,4,15);});
test("uneven and court-limited fields balance appearances",()=>{validate(10,2,6);validate(13,3,6);validate(12,2,6);validate(24,4,8);});
test("larger full fields and uneven schedule remain valid",()=>{validate(32,8,12);validate(48,12,12);validate(9,2,8);validate(6,1,6);validate(12,1,18);});
test("invalid or impossible setup fails explicitly",()=>{
  assert.equal(generateRotationalDoubles({players:players(12),courts:3,rounds:12}).status,"infeasible");
  assert.equal(generateRotationalDoubles({players:["a","a","b","c"],courts:1,rounds:1}).status,"invalid");
  assert.equal(generateRotationalDoubles({players:players(12),courts:0,rounds:1}).status,"invalid");
});

test("shared validation rejects repeated partnerships and duplicate player/court assignments",()=>{
  const roster=players(8);
  const result=generateRotationalDoubles({players:roster,courts:2,rounds:2});
  assert.equal(result.status,"ready");
  const repeated=structuredClone(result.rounds);
  repeated[1].matches=structuredClone(repeated[0].matches);
  assert.match(rotationScheduleIssue(roster,2,repeated),/partnership/);
  const duplicate=structuredClone(result.rounds);
  duplicate[0].matches[0].sideA[0]=duplicate[0].matches[0].sideB[0];
  assert.match(rotationScheduleIssue(roster,2,duplicate),/twice/);
  const court=structuredClone(result.rounds);
  court[0].matches[1].court=court[0].matches[0].court;
  assert.match(rotationScheduleIssue(roster,2,court),/court/);
});

