import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {emptyDraft} from "../src/lib/events/model.ts";

export async function verifyCommunityScale({base,request,signIn,organiser,organisation,query}){
  assert.match(base,/^https?:\/\/localhost:\d+$/);
  assert.equal(process.env.WPU_QA_NATIVE_D1,"1");
  const api="/api/event-studio/community",studio="/api/event-studio";
  const count=16;
  const draft={...emptyDraft(),title:"Fictional 16-player community clinic",venue:"QA Community Court",
    date:new Date(Date.now()+86400000*10).toISOString().slice(0,10),timezone:"Asia/Singapore",
    activities:[{id:randomUUID(),kind:"clinic",title:"Community session",time:"09:00",location:"Court 1",description:""}],
    community:{kind:"clinic",mode:"registration",capacity:count,arrival:"",detail:"Isolated fixture."}};
  const {data:{event}}=await request(studio,{cookie:organiser,status:201,body:{action:"create",organisation,draft}});
  assert.ok(!["6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","efe4f8c4-dbef-4cef-9dcb-8b04e924d732"].includes(event.id));
  const apply=(action,fields={},cookie=organiser,status=200)=>request(api,{cookie,status,body:{action,event:event.id,...fields}});
  const desk=async(cookie=organiser,status=200)=>(await request(api+"?event="+event.id,{cookie,status})).data;
  await request("/events/"+event.slug,{status:404});
  await request(studio,{cookie:organiser,body:{action:"publish",id:event.id,revision:event.revision}});
  const players=[];
  for(let i=0;i<=count;i++){
    const name="Fictional Clinic Player "+String(i+1).padStart(2,"0");
    players.push({name,...await signIn("community-scale-"+i,name,230+i)});
  }
  const reserve=(player,status=200)=>request(api,{cookie:player.cookie,status,body:{action:"reserve",name:player.name,slug:event.slug}});
  const {data:closed}=await reserve(players[0],409);
  assert.match(closed.error,/closed/i);
  await apply("open",{},players[0].cookie,404);
  await apply("open");
  for(const [i,player] of players.slice(0,count-1).entries()){
    const {data}=await reserve(player);
    assert.equal(data.total,i+1);
    assert.equal(data.booked,true);
  }
  const finalSpots=await Promise.all(players.slice(count-1).map(async player=>{
    // The generic harness expects explicit statuses; inspect the real race response
    // here without deciding beforehand which of the two authenticated players wins.
    const response=await fetch(base+api,{method:"POST",headers:{Cookie:player.cookie,"Content-Type":"application/json",Origin:base},
      body:JSON.stringify({action:"reserve",name:player.name,slug:event.slug})});
    return {player,status:response.status,data:await response.json()};
  }));
  assert.deepEqual(finalSpots.map(r=>r.status).sort(),[200,409]);
  assert.match(finalSpots.find(r=>r.status===409).data.error,/full/i);
  const winner=finalSpots.find(r=>r.status===200).player;
  const {data:retry}=await reserve(winner);
  assert.equal(retry.total,count);
  const before=await desk();
  assert.equal(before.attendees.length,count);
  assert.ok(before.attendees.every(a=>!a.present));
  await desk(players[0].cookie,404);
  await apply("check-in",{attendee:before.attendees[0].id},players[0].cookie,404);
  for(const attendee of before.attendees)await apply("check-in",{attendee:attendee.id});
  await apply("check-in",{attendee:before.attendees[0].id});
  const checked=await desk();
  assert.equal(checked.attendees.length,count);
  assert.ok(checked.attendees.every(a=>a.present));
  await apply("close");
  assert.equal((await desk()).accepting,false);
  const publicView=(await request("/events/"+event.slug)).data;
  assert.match(publicView,/Fictional 16-player community clinic/);
  assert.doesNotMatch(publicView,/Fictional Clinic Player /);
  assert.equal((await query("SELECT count(*) AS n FROM wpu_tournament_runs WHERE event_id=?",event.id))[0].n,0);
  console.log("Community 16: public programme, verified registration, last-place concurrency, repeat booking, private roster and all 16 check-ins passed; no sporting records created.");
}
