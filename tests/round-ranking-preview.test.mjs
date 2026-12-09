import assert from "node:assert/strict";
import {test} from "node:test";
import {poolMatches,checkLiveKnockout,knockoutMatches,livePoolTables} from "../src/lib/tournaments/live-pools.ts";
import {emptyRun,publicRun} from "../src/lib/tournaments/round-robin.ts";
import {calculateProvisionalAwards} from "../src/lib/tournaments/sporting-record.ts";
import {projectRoundPoints} from "../src/lib/tournaments/round-ranking-preview.ts";

const score={kind:"score",a:11,b:6};
const groups=[[0,1,2],[3,4,5],[6,7,8]];
const initial=()=>({...emptyRun(),matchFormats:{pool:1,knockout:1},pairs:groups.flat().map(i=>({id:String(i),label:"Pair "+i})),
  pools:{groups,seed:"round-points",advance:2},matches:poolMatches(groups)});
function lock(){
  const state=initial();
  state.matches=state.matches.map(m=>({...m,outcome:score}));
  const draw=checkLiveKnockout(state,"random").draw;
  assert.ok(draw);
  state.pools.knockout=draw;
  state.matches.push(...knockoutMatches(state));
  return state;
}
function save(state,id,outcome){
  state.matches=state.matches.map(m=>m.id===id?{...m,outcome}:m);
  state.matches=[...state.matches.filter(m=>m.stage!=="knockout"),...knockoutMatches(state)];
}

test("pool exits are conditional until scoring ends and qualifiers wait for the locked bracket",()=>{
  const state=initial();
  assert.deepEqual(projectRoundPoints(state,"T5").entries[0].now,{label:"If eliminated in pools",points:15});
  state.matches=state.matches.map((m,i)=>i>0?{...m,outcome:score}:m);
  assert.equal(Object.keys(projectRoundPoints(state,"T5").entries).length,9);
  state.matches[0].outcome=score;
  assert.equal(Object.keys(projectRoundPoints(state,"T5").entries).length,3);
  assert.ok(Object.values(projectRoundPoints(state,"T5").entries).every(e=>e.now.label==="Pool finish"));
  state.matches[0].outcome={kind:"walkover",winner:"b"};
  assert.deepEqual(projectRoundPoints(state,"T5"),{entries:{},paused:"walkover"});
});

test("a bye projects from the next playable round, final corrections replace the estimate and the Results formula agrees",()=>{
  const state=lock(), games=knockoutMatches(state);
  const first=games.find(m=>m.round===1);
  const withBye=games.find(m=>m.round===2&&m.a!==m.b&&[m.a,m.b].some(v=>v>=0));
  const byePair=Math.max(withBye.a,withBye.b);
  const preview=projectRoundPoints(state,"T5");
  assert.equal(preview.entries[byePair].match,withBye.id);
  assert.equal(preview.entries[byePair].now.points,68);
  assert.equal(preview.entries[first.a].now.points,45);
  assert.equal(preview.entries[first.a].nextWin.points,68);
  for(const m of games)save(state,m.id,score);
  const final=state.matches.at(-1);
  assert.equal(projectRoundPoints(state,"T5").entries[final.a].now.points,150);
  save(state,final.id,{kind:"score",a:6,b:11});
  const corrected=projectRoundPoints(state,"T5");
  assert.deepEqual(corrected.entries[final.a].now,{label:"Runner-up",points:105});
  assert.deepEqual(corrected.entries[final.b].now,{label:"Champion",points:150});
  const verified=publicRun(state,livePoolTables(state).map(t=>({name:t.name,advances:t.advances,rows:t.rows.map(({entry,...row})=>({...row,pair:entry.pair}))})));
  const edition=calculateProvisionalAwards(verified,{tier:"T5",discipline:"mixed-doubles",season:2026});
  assert.equal(Object.keys(edition.awards).length,9);
  for(const [pair,award] of Object.entries(edition.awards))assert.equal(corrected.entries[pair].now.points,award.points);
});
