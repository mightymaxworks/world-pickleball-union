import assert from "node:assert/strict";
import {test} from "node:test";
import { makeDraw, playDraw, slotId } from "../src/lib/rehearsal/draw.ts";
import { sample } from "../src/lib/rehearsal/fixture.ts";
import { playerCapacity } from "../src/lib/rehearsal/player-capacity.ts";
import { createRehearsal, projection } from "../src/lib/rehearsal/session.ts";

const make=(id,teams)=>({id,name:id,format:"single-elimination",unit:"doubles",
 entries:teams.map((players,i)=>({id:id+i,name:id+i,players,seed:i+1})),groups:[]});
function at(g,court,start){return {id:slotId(g,0),game:g.id,line:0,day:0,court,start,minutes:20,pinned:false};}
function fixtureAndSlots(divisions,pick){
  const fixture=sample("small"),draw=makeDraw(divisions),results=playDraw(draw,null);
  const slots=new Map(draw.games.map(g=>{const s=pick(g,results);return [s.id,s];}));
  return {fixture,draw,results,schedule:{slots,unplaced:[]}};
}

test("rests and overlaps cap a particular player's compatible events rather than capping everybody",()=>{
  const a=make("Open",[[1,2],[3,4]]),b=make("Mixed",[[2,1],[5,6]]),c=make("Masters",[[1,7],[8,9]]);
  const starts={Open:540,Mixed:565,Masters:600},courts={Open:1,Mixed:2,Masters:3};
  const {fixture,draw,schedule,results}=fixtureAndSlots([a,b,c],g=>at(g,courts[g.division],starts[g.division]));
  const read=(settings=fixture.settings)=>playerCapacity(fixture,draw,schedule,settings,new Map(),results);
  const cap=read();
  const p1=cap.players.find(p=>p.id===1),p2=cap.players.find(p=>p.id===2),p3=cap.players.find(p=>p.id===3);
  assert.equal(p1.events.length,3);
  assert.equal(p1.fits.length,2);
  assert.equal(p2.fits.length,1);
  assert.equal(p3.fits.length,1);
  assert.ok([p1,p2].every(p=>p.issues.some(e=>e.a==="Open"&&e.b==="Mixed"&&e.type==="scheduled"&&!e.overlap)));
  assert.equal(read({...fixture.settings,rest:5}).players.find(p=>p.id===1).fits.length,3);
});

test("a missing court slot reduces fit, including previously assigned slots invalidated by a closure",()=>{
  const a=make("Open",[[1,2],[3,4]]),b=make("Mixed",[[2,1],[5,6]]);
  const {fixture,draw,schedule,results}=fixtureAndSlots([a,b],g=>at(g,1,g.division==="Open"?540:600));
  const slot=[...schedule.slots.values()][1];
  const invalid={id:slot.id,game:slot.game,reason:"Court closed"};
  for(const exists of [true,false]){
    const slots=new Map(schedule.slots);
    if(!exists)slots.delete(slot.id);
    const cap=playerCapacity(fixture,draw,{slots,unplaced:[invalid]},fixture.settings,new Map(),results);
    assert.ok(cap.players.filter(p=>[1,2].includes(p.id)).every(p=>p.fits.length===1&&p.events.some(e=>e.division==="Mixed"&&e.missing===1)));
    assert.equal(cap.matchMinutes,20);
  }
});

test("possible advancement conflicts only limit the more cautious combination",()=>{
  const a=make("Open",[[1,2],[3,4],[5,6],[7,8]]);
  const preview=makeDraw([a]), first=preview.games.find(g=>g.round===1);
  const loser=playDraw(preview,null).get(first.id).loser.players[0];
  const b=make("Mixed",[[loser,9],[10,11]]);
  const {fixture,draw,schedule,results}=fixtureAndSlots([a,b],g=>at(g,g.division==="Open"?1:2,g.division==="Open"&&g.round===1?540+(g.number-1)*20:600));
  const before=playerCapacity(fixture,draw,schedule,fixture.settings,new Map(),results).players.find(p=>p.id===loser);
  assert.deepEqual([before.fits.length,before.room.length],[2,1]);
  assert.equal(before.issues[0].type,"possible");
  const after=playerCapacity(fixture,draw,schedule,fixture.settings,results,results).players.find(p=>p.id===loser);
  assert.deepEqual([after.fits.length,after.room.length],[2,2]);
});

test("count net court hours once, and compare the 48- and four-court championship plans",()=>{
  const full=createRehearsal(sample("championship")),limited=createRehearsal(sample("championship",true));
  const report=r=>playerCapacity(r.fixture,r.draw,r.schedule,r.settings,new Map(),projection(r));
  const high=report(full),low=report(limited);
  assert.equal(high.players.length,1500);
  assert.equal(high.fitsAll,1500);
  assert.ok(high.multiple>400);
  assert.ok(high.needsAttention>0);
  assert.ok(low.fitsAll<high.fitsAll&&low.openMinutes<high.openMinutes);
  const doubleCount={...full.settings,blocks:[...full.settings.blocks,full.settings.blocks[0]]};
  const overlap=playerCapacity(full.fixture,full.draw,full.schedule,doubleCount,new Map(),projection(full));
  assert.equal(high.openMinutes,overlap.openMinutes);
});
