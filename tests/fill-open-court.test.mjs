import assert from "node:assert/strict";
import {test} from "node:test";
import {confirmEarlyOffer,findEarlyOffers} from "../src/lib/scheduling/fill-open-court.ts";
import {openCourtPractice} from "../src/lib/scheduling/fill-open-court-practice.ts";

const edit=(board,id,patch)=>({...board,matches:board.matches.map(m=>m.id===id?{...m,...patch}:m)});
const readyFor=offer=>offer.match.players.map(player=>({offer:offer.key,player}));
test("an available court offers only the nearby match and protects 13:30 and cross-division rest",()=>{
  const board=openCourtPractice();
  const {options,skipped}=findEarlyOffers(board);
  assert.deepEqual(options.map(o=>[o.match.id,o.start,o.end]),[["ready",665,681]]);
  assert.match(skipped.find(x=>x.id==="late").reason,/Outside the early-start window/);
  assert.match(skipped.find(x=>x.id==="rest").reason,/rest/);
  assert.equal(board.matches.find(m=>m.id==="late").start,810);
  assert.equal(board.matches.find(m=>m.id==="ready").start,685);
});
test("all lineup members must confirm this exact offer; published time and other matches stay intact",()=>{
  const board=openCourtPractice(),[offer]=findEarlyOffers(board).options;
  const readiness=readyFor(offer);
  assert.match(confirmEarlyOffer(board,offer.key,readiness.slice(1)).error,/every player/);
  assert.match(confirmEarlyOffer(board,offer.key,readiness.map(r=>({...r,offer:"old"}))).error,/every player/);
  const applied=confirmEarlyOffer(board,offer.key,readiness).board;
  assert.deepEqual(applied.matches[0],{...board.matches[0],start:665,court:"Court 2",courtId:"court-2"});
  assert.equal(applied.matches[0].publishedStart,685);
  assert.equal(applied.matches[0].status,"scheduled");
  assert.deepEqual(applied.matches.slice(1),board.matches.slice(1));
  assert.equal(findEarlyOffers(applied).options.length,0);
});
test("confirmation rechecks the window, active court, lineup, match length and rest",()=>{
  const board=openCourtPractice(),[offer]=findEarlyOffers(board).options;
  for(const changed of [
    {...board,now:666},
    {...board,gap:{...board.gap,until:680}},
    edit(board,"playing",{court:"Renamed court",courtId:"court-2"}),
    edit(board,"ready",{players:["ali","mei","kai"]}),
    edit(board,"ready",{minutes:17}),
    edit(board,"finished",{players:["ali","ren"],finishedAt:"2027-05-08T10:59:00Z"}),
    edit(board,"playing",{players:["ali","wei"]}),
  ])assert.match(confirmEarlyOffer(changed,offer.key,readyFor(offer)).error,/no longer available/);
});
test("the turnover buffer protects the next court booking and does not move it",()=>{
  const board=edit(openCourtPractice(),"next",{start:683,publishedStart:683});
  assert.equal(findEarlyOffers(board).options.length,0);
});
