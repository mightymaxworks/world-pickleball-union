import test from "node:test";
import assert from "node:assert/strict";
import { createStandaloneKnockout } from "../src/lib/tournaments/standalone-knockout.ts";
import { knockoutMatches } from "../src/lib/tournaments/live-pools.ts";
import { emptyRun } from "../src/lib/tournaments/round-robin.ts";

test("explicit seeds fill the full bracket, protecting high seeds and assigning only real matches",()=>{
  for(let count=2;count<=64;count++){
    const entries=Array.from({length:count},(_,i)=>({id:"e"+i,label:"Entrant "+i}));
    const seedOrder=entries.map(e=>e.id).reverse(),draw=createStandaloneKnockout(entries,seedOrder);
    const n=draw.seats.length;
    assert.equal(draw.seats[0],"seed-1");
    assert.equal(draw.seats[n-1],"seed-2");
    if(n>=8){
      assert.ok(draw.seats.indexOf("seed-3")<n/2);
      assert.ok(draw.seats.indexOf("seed-4")>=n/2||count===3);
    }
    assert.deepEqual(draw.receipt.byeRecipients.map(b=>b.seed).sort((a,b)=>a-b),Array.from({length:n-count},(_,i)=>i+1));
    assert.equal(knockoutMatches({...emptyRun(),pairs:entries,standaloneKnockout:draw}).length,count-1);
    assert.equal(createStandaloneKnockout(entries,seedOrder.map(()=>seedOrder[0])),null);
  }
});
