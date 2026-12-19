import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {newDivision} from "../src/lib/events/competition.ts";
import {emptyDraft} from "../src/lib/events/model.ts";
import {defaultPlan,timeMinutes} from "../src/lib/scheduling/planner.ts";

/** Actual local Event Studio API, native isolated D1. Deliberately not production,
 * not a performance claim, and not the independent first-time organiser test. */
export async function verifyEventScale({request,organiser,organisation,query,base},count){
  assert.ok([96,300].includes(count));
  assert.match(base,/^https?:\/\/localhost:\d+$/);
  assert.equal(process.env.WPU_QA_NATIVE_D1,"1");
  const studio="/api/event-studio",run=studio+"/run",entries=studio+"/entries";
  const post=(path,body,status=200)=>request(path,{cookie:organiser,body,status});
  const dayCount=count===96?2:3,courtCount=count===96?8:16,groupSize=count===96?16:15;
  const days=Array.from({length:dayCount},(_,i)=>new Date(Date.now()+(8+i)*86400000).toISOString().slice(0,10));
  const ids=Array.from({length:count},(_,i)=>"athlete-"+String(i).padStart(3,"0"));
  const singles=Array.from({length:count/groupSize},(_,i)=>({
    division:{...newDivision("singles",randomUUID(),[]),name:"Scale Singles "+(i+1),format:"round-robin",capacity:groupSize},
    people:ids.slice(i*groupSize,(i+1)*groupSize),poolCount:count===96?4:3,day:days[i%dayCount]
  }));
  const doubles=Array.from({length:count===96?2:5},(_,i)=>({
    division:{...newDivision("doubles",randomUUID(),[]),name:"Scale Doubles "+(i+1),format:"round-robin",capacity:12},
    // Every pair is composed of two entrants from different singles flights.
    people:Array.from({length:12},(_,j)=>[ids[i*12+j],ids[count/2+i*12+j]]).flat(),
    poolCount:3,day:days[i%dayCount]
  }));
  const specifications=[...singles,...doubles];
  const draft={...emptyDraft(),title:"Isolated "+count+"-player Scale QA",date:days[0],timezone:"Asia/Singapore",
    venue:"Fictional Scale Courts",divisions:specifications.map(x=>x.division)};
  const {data:{event:created}}=await post(studio,{action:"create",organisation,draft},201);
  assert.ok(!["6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","efe4f8c4-dbef-4cef-9dcb-8b04e924d732"].includes(created.id));
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  env.WPU_EXTERNAL_ROSTER_EVENT_ID=created.id;
  const {data:{event}}=await post(studio,{action:"publish",id:created.id,revision:created.revision});
  const params=d=>({event:event.id,division:d.id,entrantKind:d.kind==="singles"?"singles":"doubles"});
  const read=async d=>(await request(run+"?"+new URLSearchParams(params(d)),{cookie:organiser})).data.run;
  const action=async(d,current,name,extra={})=>(await post(run,{...params(d),revision:current.revision,action:name,...extra})).data.run;
  const first=ids=>ids.map((id,i)=>"Scale,"+id+",male,1990-01-01,"+id+","+("pair-"+Math.floor(i/2)));
  const identityRows=new Map();
  let fixtureCount=0;
  for(const [i,s] of specifications.entries()){
    const d=s.division;
    const lines=d.kind==="singles"?s.people.map(id=>"Scale,"+id+",male,1990-01-01,"+id+","):first(s.people);
    const csv="first_name,last_name,gender,date_of_birth,player_id,team_id\n"+lines.join("\n");
    const command={event:event.id,division:d.id,csv};
    const {data:preview}=await post(entries,{action:"preview-external",...command});
    assert.equal(preview.preview.length,d.capacity,"Import must preserve full division roster");
    await post(entries,{action:"import-external",...command,receipt:preview.receipt});
    let current=await read(d);
    assert.equal(current.candidates.length,d.capacity);
    current=await action(d,current,"check-in",{ids:current.candidates.map(c=>c.id)});
    current=await action(d,current,"lock",{poolCount:s.poolCount});
    assert.equal(current.state.pairs.length,d.capacity);
    assert.equal(current.state.pools.groups.length,s.poolCount);
    assert.equal(current.state.pools.poolOnly,true);
    const people=current.state.pairs.flatMap(p=>p.externalPlayers??[]);
    assert.equal(new Set(people).size,s.people.length,"Every synthetic person must have a stable event key");
    identityRows.set(d.id,people);
    fixtureCount+=current.state.matches.length;
    console.log("Scale roster and draw "+(i+1)+"/"+specifications.length+" locked.");
  }
  const allSingles=new Set(singles.flatMap(s=>identityRows.get(s.division.id)));
  assert.equal(allSingles.size,count,"Count unique players rather than division entries");
  assert.ok(doubles.every(s=>identityRows.get(s.division.id).every(p=>allSingles.has(p))),"Cross-division identity must survive import");
  const courts=Array.from({length:courtCount},(_,i)=>({id:"court-"+(i+1),name:"Court "+(i+1)}));
  const rest=10,minutes=15,start=480,end=1200;
  const plan={...defaultPlan(days[0]),days,courts,
    windows:days.flatMap(date=>courts.map(c=>({date,court:c.id,start,end}))),
    rules:specifications.map(s=>({division:s.division.id,size:s.division.capacity,minutes,rest,days:[s.day],preferred:s.day,start,end,split:false}))};
  await post(studio+"/schedule",{event:event.id,revision:0,book:{plans:[plan]}});
  const board=async()=>(await request(run+"?"+new URLSearchParams({event:event.id,view:"schedule"}),{cookie:organiser})).data;
  const revisions=async()=>query("SELECT division_id,revision FROM wpu_tournament_runs WHERE event_id=? ORDER BY division_id",event.id);
  const booked=b=>b.matches.filter(m=>m.court&&m.time).length;
  let snapshot=await board();
  assert.equal(snapshot.matches.length,fixtureCount);
  assert.equal(booked(snapshot),0);
  for(let batch=0;booked(snapshot)<fixtureCount&&batch<Math.ceil(fixtureCount/25)+10;batch++){
    const before=await revisions(), previous=booked(snapshot);
    const {data:suggestion}=await post(run,{event:event.id,action:"suggest-court-plan",date:days[0],wholeEvent:true});
    assert.ok(suggestion.moves.length>0&&suggestion.moves.length<=100);
    assert.equal(suggestion.preview.changes.length,suggestion.moves.length);
    assert.deepEqual(await revisions(),before,"Preview must not write sporting state");
    const command={event:event.id,action:"event-court-plan",moves:suggestion.moves,basis:suggestion.basis,receipt:suggestion.preview.receipt,confirmed:true};
    const {data:applied}=await post(run,command);
    assert.equal(applied.applied,suggestion.moves.length);
    snapshot=await board();
    assert.equal(booked(snapshot),previous+applied.applied,"Every reviewed batch must make exact progress");
    await post(run,command,409);
    console.log("Scale scheduling "+booked(snapshot)+"/"+fixtureCount+" confirmed, stale replay rejected.");
  }
  assert.equal(booked(snapshot),fixtureCount,"A partially allocated event must never pass the full-scale gate");
  assert.deepEqual([...new Set(snapshot.matches.map(m=>m.day))].sort(),days);
  // Independent audit: inspect complete saved run states and real shared event
  // keys, not the recommendation's claims. Court and player timelines are
  // checked across every division and both sides of midnight.
  const perCourt=new Map(),perPlayer=new Map();
  const push=(map,key,row)=>{const a=map.get(key)??[];a.push(row);map.set(key,a);};
  const allRuns=new Map();
  for(const spec of specifications){
    const d=spec.division,current=await read(d);
    allRuns.set(d.id,current);
    for(const m of current.state.matches){
      const date=m.date??days[0], minute=timeMinutes(m.time),duration=current.state.courtMinutes?.play;
      assert.equal(date,spec.day);
      assert.equal(duration,minutes);
      assert.ok(Number.isFinite(minute)&&minute>=start&&minute+duration<=end);
      assert.ok(courts.some(c=>c.id===m.courtId&&c.name===m.court));
      const startAt=Date.parse(date+"T00:00:00Z")/60000+minute;
      const slot={start:startAt,end:startAt+duration,division:d.id,match:m.id};
      push(perCourt,m.courtId,slot);
      for(const person of [m.a,m.b].flatMap(n=>current.state.pairs[n].externalPlayers??[]))push(perPlayer,person,slot);
    }
  }
  assert.equal(perPlayer.size,count);
  const check=(map,gap)=>{for(const [key,rows] of map){rows.sort((a,b)=>a.start-b.start);for(let i=1;i<rows.length;i++)assert.ok(rows[i].start>=rows[i-1].end+gap,"Clash/rest violation in "+key);}};
  check(perCourt,0);check(perPlayer,rest);
  console.log("Independent saved-schedule audit passed: "+count+" unique players, "+fixtureCount+" bookings across "+dayCount+" days.");
  // Every score is entered via the existing authorised HTTP command, not SQL.
  // This fixture is local and cannot emit official real-world sporting results.
  for(const spec of specifications){
    const d=spec.division;
    let current=allRuns.get(d.id);
    for(const m of current.state.matches)current=await action(d,current,"score",{match:m.id,outcome:{kind:"score",a:11,b:5}});
    current=await action(d,current,"publish",{confirmed:true});
    await request("/events/"+event.slug+"/results/"+d.id);
    console.log("Published isolated division "+d.name+" with "+current.state.matches.length+" results.");
  }
  const {data:{closeout}}=await request(run+"?"+new URLSearchParams({event:event.id,view:"event-closeout"}),{cookie:organiser});
  assert.equal(closeout.divisions.length,specifications.length);
  assert.ok(closeout.divisions.every(d=>d.verifiedRevision===d.liveRevision&&d.verifiedRevision!==null));
  console.log("Complete isolated "+count+"-player import, draw, scheduling, independent verification, scoring and publication passed.");
}
