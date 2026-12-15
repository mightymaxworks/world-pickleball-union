import assert from "node:assert/strict";
import { test } from "node:test";
import { knockoutMatches } from "../src/lib/tournaments/live-pools.ts";
import { outcomeWinner, publicRun } from "../src/lib/tournaments/round-robin.ts";
import { createStandaloneKnockout } from "../src/lib/tournaments/standalone-knockout.ts";

test("every supported field size plays to a two-loss elimination with either grand final outcome",()=>{
  for(let size=2;size<=64;size++)for(const reset of [false,true]){
    const pairs=Array.from({length:size},(_,i)=>({id:String(i),label:"Seed "+(i+1)}));
    const state={checkedIn:pairs.map(p=>p.id),pairs,matches:[],
      standaloneKnockout:createStandaloneKnockout(pairs,pairs.map(p=>p.id),"double-elimination")};
    state.matches=knockoutMatches(state);
    const losses=new Map();
    let played=0;
    while(state.matches.some(m=>!m.outcome)){
      const match=state.matches.find(m=>!m.outcome&&m.a>=0&&m.b>=0);
      assert.ok(match,"match ready for a field of "+size);
      assert.notEqual(match.a,match.b);
      assert.ok([match.a,match.b].every(i=>(losses.get(i)??0)<2));
      match.outcome={kind:"walkover",winner:reset&&match.bracketPhase==="Grand final"?"b":"a"};
      const loser=match[outcomeWinner(match.outcome)==="a"?"b":"a"];
      losses.set(loser,(losses.get(loser)??0)+1);
      played++;
      state.matches=knockoutMatches(state);
    }
    const { final }=publicRun(state);
    assert.equal(losses.get(final.winner)??0,reset?1:0);
    assert.ok([...losses].every(([entrant,n])=>entrant===final.winner||n===2));
    assert.equal(played,2*size-(reset?1:2));
  }
});
