import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allSplit, buildBracket, earliestPoolRematch, firstOpponents, knockoutSeedOrder, openingByes, opponentOptions, protectedSeats, qualification, seededRanks, seedPools, slotLabel, swapBracket, validateBracket } from '../src/lib/rehearsal/pool-draw.ts';
import { eligibleStandings, standings, makeDraw, playDraw } from '../src/lib/rehearsal/draw.ts';
import { poolDefaults, poolReceipt, previewPlan } from '../src/lib/rehearsal/pool-plan.ts';
import { createRehearsal, certifyPoolDraw, moveEntrant, nextRound, poolQualifiers, rehearsePoolWithdrawal, replay, resultsFor, runAll, updatePoolDraw } from '../src/lib/rehearsal/session.ts';

const range=n=>Array.from({length:n},(_,i)=>i+1);
const ids=range(16);
const q16=qualification([4,4,4,4],2).map(q=>({...q,points:[100,80,70,90][q.pool]}));
test('snake seeds 1 and 2 in A and D, protects the pool pots and balances 13 complete entries',()=>{
  assert.deepEqual(seedPools(ids,4,'snake','seed'),[[1,8,9,16],[3,6,11,14],[4,5,12,13],[2,7,10,15]]);
  const pots=seedPools(ids.slice(0,13),4,'pots','published sample');
  assert.deepEqual(pots.map(g=>g.length).sort(),[3,3,3,4]);
  assert.deepEqual(pots.map(g=>g[0]),[1,3,4,2]);
  assert.equal(new Set(pots.flat()).size,13);
  assert.ok(pots.every(g=>new Set(g.map(x=>Math.ceil(x/4))).size===g.length));
  assert.deepEqual(seedPools(ids.slice(0,13),4,'pots','published sample'),pots);
});
test('four protected pool winners occupy seeded quarters, opponents are randomized subject to separation',()=>{
  const layouts=[];
  for(const seed of ['first','second','third','fourth','fifth','sixth']){
    const res=buildBracket(q16,'seeded',seed);
    assert.ok(res.layout,res.reason);
    const {seats}=res.layout;
    assert.deepEqual([seats[0],seats[2],seats[5],seats[7]].map(slotLabel),['A1','B1','C1','D1']);
    assert.deepEqual(validateBracket(q16,seats,protectedSeats(q16,seed)),[]);
    assert.ok(allSplit(q16,seats));
    assert.equal(earliestPoolRematch(seats),'Final');
    const available=opponentOptions(q16,'seeded',seed,res.layout,'0:1');
    assert.deepEqual(available,{options:['2:2','3:2'],exact:true});
    layouts.push(seats.join());
  }
  assert.ok(new Set(layouts).size>1);
});
test('detect a forced two-pool crossover even in Full Random',()=>{
  const qs=qualification([4,4],2);
  for(const mode of ['seeded','random']){
    const {layout}=buildBracket(qs,mode,'check');
    assert.deepEqual(opponentOptions(qs,mode,'check',layout,'0:1'),{options:['1:2'],exact:true});
  }
});
test('24 entries always give byes to seeds 1–4 while randomizing matchups and preventing after-bye rematches',()=>{
  const qs=qualification([4,4,4,4,4,4],2).map(q=>({...q,points:10-q.pool}));
  const observed=new Set();
  for(let i=0;i<12;i++){
    const seed='draw-'+i, result=buildBracket(qs,'seeded',seed);
    assert.ok(result.layout,result.reason);
    const {layout}=result,{seats}=layout;
    assert.equal(seats.length,16);
    assert.equal(seats.filter(s=>s===null).length,4);
    const byeWinners=openingByes(seats).map(b=>b.qualifier);
    assert.deepEqual(byeWinners.slice().sort(),['0:1','1:1','2:1','3:1']);
    const ranks=seededRanks(qs,seed);
    assert.deepEqual(byeWinners.map(key=>ranks.get(key)),[1,3,4,2]);
    assert.equal(ranks.get(seats[0]),1);
    assert.equal(ranks.get(seats.at(-1)),2);
    observed.add(firstOpponents(seats,'0:1').sort().join(','));
    assert.equal(layout.mixed,2);
    assert.deepEqual(validateBracket(qs,seats),[]);
    assert.ok(allSplit(qs,seats));
    assert.deepEqual(buildBracket(qs,'seeded',seed),result);
  }
  assert.ok(observed.size>1);
  const invalid=['0:1',null,'1:2','0:2','1:1',null,'2:1','2:2'];
  const six=qualification([4,4,4],2);
  assert.ok(firstOpponents(invalid,'0:1').includes('0:2'));
  assert.match(validateBracket(six,invalid).join(' '),/first played/);
  assert.match(validateBracket(six,swapBracket(invalid,0,2),new Map([[0,'0:1']])).join(' '),/protected seed/);
});
test('odd qualifiers get the right byes, and large full draws preserve separation',()=>{
  const qs=qualification([3,3,3,3,3],2).filter(q=>!(q.pool===4&&q.place===2));
  const odd=buildBracket(qs,'random','odd-nine').layout;
  assert.ok(odd);
  assert.equal(odd.seats.length,16);
  assert.equal(odd.seats.filter(s=>s===null).length,7);
  assert.deepEqual(validateBracket(qs,odd.seats),[]);
  const field=qualification(range(64).map(()=>4),2);
  const large=buildBracket(field,'random','championship').layout;
  assert.ok(large);
  assert.ok(allSplit(field,large.seats));
  assert.equal(large.seats.length,128);
  assert.equal(opponentOptions(field,'random','championship',large,'0:2').options.length,63);
});
function fixture(count=4,points=true){
  const entries=range(count*4).map(i=>({id:'x'+i,name:'Entry '+i,seed:i,players:[i],...(points?{points:100-i}:{})}));
  const d={id:'singles',name:'Singles',unit:'singles',format:'pools',entries,groups:seedPools(entries,count,'snake','pool')};
  const settings=poolDefaults(d.id);
  return {name:'Private',divisions:[{...d,poolPlan:previewPlan(d,settings)}],days:['2027-06-03'],participants:entries.length,
    courts:range(8).map(id=>({id,name:'Court '+id,venue:'Test'})),notes:[],
    settings:{courtCount:8,opening:480,closing:1320,minutes:15,rest:10,blocks:[]}};
}
test('pool play locks before knockout, existing matches stay put, and a draw receipt reproduces the bracket',()=>{
  let r=createRehearsal(fixture()),d=r.draw.divisions[0];
  assert.match(certifyPoolDraw(r,d.id,'one').error,/pool matches/);
  assert.equal(nextRound(r,d.id).count,8);
  r=runAll(r);
  const played=resultsFor(r), last=[...r.schedule.slots].filter(([,s])=>r.draw.byId.get(s.game).group);
  assert.equal(played.size,24);
  assert.equal(nextRound(r,d.id).count,0);
  const standings=poolQualifiers(r,d);
  const result=certifyPoolDraw(r,d.id,'recorded'), certified=result.state;
  assert.ok(certified,result.error);
  d=certified.draw.divisions[0];
  assert.equal(d.poolPlan.certified.seed,'recorded');
  assert.deepEqual(resultsFor(certified),played);
  for(const [id,s] of last)assert.equal(certified.schedule.slots.get(id).start,s.start);
  assert.equal(nextRound(certified,d.id).count,4);
  const receipt=poolReceipt(d);
  assert.deepEqual(receipt.qualifiers.map(q=>q.entry),standings.entries);
  assert.deepEqual(buildBracket(standings.qualifiers,'seeded',receipt.drawSeed).layout.seats,receipt.slots);
  assert.match(certifyPoolDraw(certified,d.id,'reroll').error,/not ready/);
  assert.equal(moveEntrant(certified,{division:d.id,entry:d.groups[0][0].id,group:1}),null);
  assert.equal(resultsFor(replay(runAll(certified))).size,24);
  const late=rehearsePoolWithdrawal(certified,d.id,receipt.qualifiers[0].entry).state;
  assert.deepEqual(poolReceipt(late.draw.divisions[0]).slots,receipt.slots);
  assert.equal([...resultsFor(runAll(late)).values()].filter(m=>m.walkover).length,1);
});
test('during-pool withdrawal excludes matches and preserves the other results',()=>{
  const initial=createRehearsal(fixture()),d=initial.draw.divisions[0],entry=d.groups[0][0].id;
  const r=nextRound(initial,d.id).state, before=resultsFor(r);
  const result=rehearsePoolWithdrawal(r,d.id,entry);
  assert.ok(result.state,result.error);
  const now=resultsFor(result.state);
  assert.equal(now.size,before.size-1);
  assert.ok([...now.values()].every(m=>m.a.id!==entry&&m.b.id!==entry));
  assert.equal(result.state.draw.groups[0].games.length,3);
  assert.equal(result.state.draw.groups[0].qualify,2);
  assert.equal(eligibleStandings(result.state.draw.groups[0],resultsFor(runAll(result.state))).length,3);
});
test('before-draw withdrawal promotes from the same pool without altering played scores',()=>{
  const r=runAll(createRehearsal(fixture())),d=r.draw.divisions[0];
  const before=resultsFor(r), qual=poolQualifiers(r,d), out=qual.entries[0];
  const result=rehearsePoolWithdrawal(r,d.id,out), amended=result.state;
  assert.ok(amended,result.error);
  assert.deepEqual(resultsFor(amended),before);
  const next=poolQualifiers(amended,amended.draw.divisions[0]).entries;
  assert.equal(next[0],qual.entries[1]);
  assert.ok(d.groups[0].some(e=>e.id===next[1]));
  assert.deepEqual(next.slice(2),qual.entries.slice(2));
});
test('missing official points cannot be treated as an official ranking, manual layouts validate as entered',()=>{
  const r=runAll(createRehearsal(fixture(4,false))),d=r.draw.divisions[0];
  assert.match(certifyPoolDraw(r,d.id,'seeded').error,/frozen points/);
  const settings={...d.poolPlan.settings,mode:'manual'};
  const qs=qualification([4,4,4,4],2);
  const seats=['0:1','1:2','2:1','3:2','1:1','0:2','3:1','2:2'];
  assert.deepEqual(validateBracket(qs,seats),[]);
  const bad=updatePoolDraw(r,d.id,settings,4,swapBracket(seats,1,5)).state;
  assert.equal(resultsFor(bad).size,resultsFor(r).size);
  assert.match(certifyPoolDraw(runAll(bad),d.id,'manual').error,/first played/);
  const choice=updatePoolDraw(r,d.id,settings,4,seats).state;
  assert.deepEqual(poolReceipt(certifyPoolDraw(runAll(choice),d.id,'manual').state.draw.divisions[0]).slots,seats);
});
test('pool standing uses the head-to-head result ahead of points and does not need entry seed',()=>{
  const d=fixture().divisions[0],draw=makeDraw([d]),group=draw.groups[0], [a,b,c,x]=group.entries;
  const winners=new Map([[a.id+':'+b.id,a],[a.id+':'+c.id,a],[a.id+':'+x.id,x],[b.id+':'+c.id,b],[b.id+':'+x.id,b],[c.id+':'+x.id,c]]);
  const results=new Map(group.games.map(g=>{
    const first=draw.entries.get(g.a.id),second=draw.entries.get(g.b.id);
    const winner=winners.get(first.id+':'+second.id)??winners.get(second.id+':'+first.id);
    const loser=winner===first?second:first, huge=winner===b;
    return [g.id,{a:first,b:second,winner,loser,scores:winner===first?[[11,huge?0:9]]:[[huge?0:9,11]]}];
  }));
  assert.ok(standings(group,results).find(s=>s.entry===b).difference>standings(group,results)[0].difference);
  assert.deepEqual(standings(group,results).map(s=>s.entry.id),[a.id,b.id,c.id,x.id]);
  assert.equal(playDraw(draw,null).size,31);
});

test("a rehearsal start locks pools and a manual score survives knockout setup",async()=>{
  const {startRehearsalMatch,scoreRehearsalMatch}=await import("../src/lib/rehearsal/session.ts");
  const lab=createRehearsal(fixture(4,false)),d=lab.draw.divisions[0];
  const game=lab.draw.groups.flatMap(g=>g.games).find(g=>lab.schedule.slots.has(g.id+".0"));
  assert.ok(game);
  const start=startRehearsalMatch(lab,game.id);
  assert.ok(start.state,start.error);
  assert.equal(moveEntrant(start.state,{division:d.id,entry:d.groups[0][0].id,group:1,swap:d.groups[1][0].id}),null);
  assert.match(updatePoolDraw(start.state,d.id,{...d.poolPlan.settings,advance:1},4).error,/locked/);
  assert.equal(scoreRehearsalMatch(start.state,game.id,{kind:"score",a:10,b:10}).state,undefined);
  const scored=scoreRehearsalMatch(start.state,game.id,{kind:"score",a:11,b:4}).state;
  assert.deepEqual(resultsFor(scored).get(game.id).scores,[[11,4]]);
  assert.match(scoreRehearsalMatch(scored,game.id,{kind:"score",a:4,b:11}).error,/reason/);
  const played=runAll(scored);
  assert.deepEqual(resultsFor(played).get(game.id).scores,[[11,4]]);
  const updated=updatePoolDraw(played,d.id,{...d.poolPlan.settings,mode:"random"},4).state;
  assert.deepEqual(resultsFor(updated).get(game.id).scores,[[11,4]]);
});

test("opening byes are visible bracket seats, not scoreable matches",async()=>{
  const {openingByes}=await import("../src/lib/rehearsal/pool-draw.ts");
  const layout=buildBracket(qualification([4,4,4,4,4,4],2),"random","twelve").layout;
  assert.equal(layout.seats.length,16);
  assert.equal(openingByes(layout.seats).length,4);
  assert.equal(new Set(openingByes(layout.seats).map(b=>b.index)).size,4);
  assert.equal(openingByes(Array.from({length:16},(_,i)=>String(i))).length,0);
});

test("private match formats can change before play without replacing the schedule",async()=>{
  const {setRehearsalMatchFormats,startRehearsalMatch,scoreRehearsalMatch}=await import("../src/lib/rehearsal/session.ts");
  const lab=createRehearsal(fixture(4,false)),d=lab.draw.divisions[0];
  const game=lab.draw.groups.flatMap(g=>g.games).find(g=>lab.schedule.slots.has(g.id+".0"));
  assert.ok(game);
  const changed=setRehearsalMatchFormats(lab,d.id,{pool:3,knockout:1}).state;
  assert.equal(changed.schedule,lab.schedule);
  assert.equal(changed.fixture,lab.fixture);
  assert.deepEqual(changed.draw.games.map(g=>g.id),lab.draw.games.map(g=>g.id));
  assert.equal(changed.draw.byId.get(game.id).bestOf,3);
  const started=startRehearsalMatch(changed,game.id).state;
  assert.match(setRehearsalMatchFormats(started,d.id,{pool:1,knockout:1}).error,/locked/);
  assert.match(scoreRehearsalMatch(started,game.id,{kind:"score",a:11,b:9}).error,/completed score/);
  assert.deepEqual(resultsFor(scoreRehearsalMatch(started,game.id,{kind:"series",games:[[11,7],[8,11],[11,9]]}).state).get(game.id).scores,[[11,7],[8,11],[11,9]]);
});

test('bracket simulation requires certification and only advances the selected knockout',async()=>{
  const {simulateKnockout}=await import('../src/lib/rehearsal/session.ts');
  const base=fixture(),[division]=base.divisions;
  const second={...division,id:'other',entries:division.entries.map(e=>({...e,id:e.id+'-other'})),
    groups:division.groups.map(g=>g.map(e=>({...e,id:e.id+'-other'})))};
  const setup=createRehearsal({...base,divisions:[division,second]});
  assert.equal(simulateKnockout(setup,division.id,true).state,setup);
  const pools=runAll(setup);
  assert.equal(simulateKnockout(pools,division.id).count,0);
  const locked=certifyPoolDraw(pools,division.id,'bracket-simulation').state;
  assert.ok(locked);
  const opening=simulateKnockout(locked,division.id);
  assert.equal(opening.count,4);
  assert.equal(opening.stage,'Quarterfinals');
  assert.equal(resultsFor(opening.state).size,resultsFor(locked).size+4);
  const finish=simulateKnockout(opening.state,division.id,true);
  assert.equal(finish.count,3);
  assert.equal(finish.state.draw.byId.get(finish.last).stage,'Final');
  assert.ok(resultsFor(finish.state).has(finish.last));
  for(const id of finish.state.played)if(!locked.played.has(id)){
    const g=locked.draw.byId.get(id);
    assert.equal(g.division,division.id);
    assert.equal(g.group,undefined);
  }
  assert.equal(simulateKnockout(finish.state,division.id,true).state,finish.state);
});

test('ties at the bye cutoff use the recorded lot while Full Random still varies its bye recipients',()=>{
 const qs=qualification([4,4,4,4,4,4],2).map(q=>({...q,points:[100,90,80,70,70,10][q.pool]}));
 const tied=new Set(),random=new Set();
 for(let i=0;i<24;i++){
   const seed='bye-lot-'+i, seeded=buildBracket(qs,'seeded',seed).layout;
   assert.ok(seeded);
   const recipients=openingByes(seeded.seats).map(b=>b.qualifier);
   assert.ok(['0:1','1:1','2:1'].every(k=>recipients.includes(k)));
   assert.equal(recipients.filter(k=>k==='3:1'||k==='4:1').length,1);
   tied.add(recipients.includes('3:1'));
   const draw=buildBracket(qs,'random',seed).layout;
   assert.ok(draw);
   random.add(openingByes(draw.seats).map(b=>b.qualifier).sort().join(','));
 }
 assert.equal(tied.size,2);
 assert.ok(random.size>1);
});

test('certifying a seeded rehearsal records bye recipients and keeps high seeds above higher-point runners-up',()=>{
 const rehearsal=runAll(createRehearsal(fixture(6)));
 const d=rehearsal.draw.divisions[0], actual=poolQualifiers(rehearsal,d);
 const opponents=new Set();
 const positions=new Set();
 for(let i=0;i<12;i++){
   const {state,error}=certifyPoolDraw(rehearsal,d.id,'rehearsal-'+i);
   assert.ok(state,error);
   const receipt=poolReceipt(state.draw.divisions[0]);
   const forced=[...actual.qualifiers].filter(q=>q.place===1).sort((a,b)=>b.points-a.points).slice(0,4).map(q=>q.pool+':1').sort();
   assert.deepEqual(receipt.seededByeRecipients.map(b=>b.slot).sort(),forced);
   assert.deepEqual(receipt.seededByeRecipients.map(b=>b.seed).sort(),[1,2,3,4]);
   opponents.add(firstOpponents(receipt.slots,forced[0]).sort().join());
   positions.add(receipt.slots.join());
 }
 assert.ok(opponents.size>1);
 assert.ok(positions.size>1);
});

test("WPU seeded knockout quarters let 1 and 2 meet only in the final",()=>{
 for(const size of [4,8,16,32,64,128]){
   const order=knockoutSeedOrder(size), meet=(a,b)=>Math.floor(Math.log2(order.indexOf(a)^order.indexOf(b)))+1;
   const final=Math.log2(size);
   assert.equal(order[0],1);
   assert.equal(order.at(-1),2);
   assert.deepEqual(order.filter(n=>n<=4),[1,3,4,2]);
   assert.equal(meet(1,3),final-1);
   assert.equal(meet(2,4),final-1);
   assert.equal(meet(1,2),final);
   if(size>4)for(let i=0;i<size;i+=2)assert.equal(order[i]+order[i+1],size+1);
 }
});

test("opponent checks on a previously locked seeded layout keep its original halves",()=>{
 const legacy={seats:['0:1','1:2','2:1','3:2','3:1','0:2','1:1','2:2'],split:true,mixed:4};
 assert.deepEqual(opponentOptions(q16,'seeded','legacy',legacy,'0:1'),{options:['1:2','3:2'],exact:true});
 assert.deepEqual(legacy.seats,['0:1','1:2','2:1','3:2','3:1','0:2','1:1','2:2']);
});
