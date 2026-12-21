import assert from "node:assert/strict";
import { clubRules } from "../src/lib/team-events/fixture.ts";

export async function verifyHarbourCourtSeed({event,request,signIn,organiser,query}){
  const organiserApi="/api/event-studio/run",teamApi="/api/event-studio/private-team",id=event.id;
  const teams=["Test Harbour","Test Summit","Test River","Test Grove","Test Metro","Test Horizon"];
  const [singles,doubles]=event.draft.divisions;
  const seed=(status,cookie=organiser,confirmed=true,event=id)=>request(organiserApi,{
    cookie,status,body:{action:"seed-harbour-courts",event,confirmed},
  });
  await seed(409);
  let revision=0,run;
  const team=async (action,body)=>{
    const {data}=await request(teamApi,{cookie:organiser,body:{event:id,revision,action,...body}});
    ({revision,run}=data);
  };
  await team("create",{rules:clubRules(),format:"pools-knockout",teamNames:teams});
  for(const name of teams){
    for(const suffix of ["Starter One","Starter Two","Reserve"])
      await team("add-roster-player",{team:name,player:{firstName:"Test",lastName:name.slice(5)+" "+suffix,gender:"male",birthDate:"1990-01-10"}});
    await team("set-reserve",{team:name,player:run.teams.find(t=>t.name===name).members.at(-1).id,reserve:true});
  }
  await request("/api/event-studio",{cookie:organiser,body:{action:"publish",id,revision:event.revision}});
  await seed(422,organiser,false);
  const {cookie}=await signIn("harbour-seed-outsider","Test Outsider",80);
  await seed(404,cookie);
  await seed(404,organiser,"ignored","ffffeeee-dddd-4ccc-8bbb-aaaaaaaaaaaa");
  const concurrent=await Promise.allSettled([seed(200),seed(200)]);
  const success=concurrent.filter(x=>x.status==="fulfilled");
  assert.equal(success.length,1);
  assert.match(concurrent.find(x=>x.status==="rejected").reason.message,/409 !== 200/);
  assert.equal(success[0].value.data.booked,9);
  assert.equal(success[0].value.data.sharedPlayer,"Test Cross-Division Player");
  await seed(409);
  const [shared]=await query("SELECT id FROM wpu_persons WHERE display_name='Test Cross-Division Player'");
  assert.equal((await query("SELECT count(*) AS n FROM wpu_accounts WHERE person_id=?",shared.id))[0].n,0);
  assert.equal((await query("SELECT count(*) AS n FROM wpu_player_profiles WHERE person_id=?",shared.id))[0].n,0);
  assert.equal((await query("SELECT count(*) AS n FROM wpu_event_entries WHERE event_id=? AND (lead_id=? OR partner_id=?)",id,shared.id,shared.id))[0].n,2);
  assert.match((await query("SELECT state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",id))[0].state_json,new RegExp(shared.id));
  assert.deepEqual((await query("SELECT paused,fee_minor FROM wpu_event_registration WHERE event_id=?",id)).map(x=>[x.paused,x.fee_minor]),[[1,0],[1,0]]);
  const readBoard=async()=> (await request(organiserApi+"?"+new URLSearchParams({event:id,view:"schedule"}),{cookie:organiser})).data;
  const before=await readBoard();
  assert.equal(before.matches.length,9);
  const teamMatches=before.matches.filter(m=>m.team);
  assert.equal(teamMatches.length,3);
  const anchor=before.matches.filter(m=>m.division===singles.id).sort((a,b)=>a.time.localeCompare(b.time))[0];
  const payload={event:id,action:"event-court-delay",anchor:anchor.id,minutes:5};
  const {data:{preview}}=await request(organiserApi,{cookie:organiser,body:{...payload,preview:true}});
  assert.equal(preview.changes[0].after,"09:05");
  assert.equal(preview.changes.length,4);
  assert.deepEqual(new Set(preview.changes.map(c=>c.division)),new Set([singles.id,doubles.id]));
  assert.deepEqual((await readBoard()).matches,before.matches);
  await request(organiserApi,{cookie:organiser,body:{...payload,confirmed:true,receipt:preview.receipt}});
  const revised=await readBoard();
  assert.equal(revised.matches.find(m=>m.id===anchor.id).time,"09:05");
  assert.deepEqual(revised.matches.filter(m=>m.team),teamMatches);
  const sharedDoubles=revised.matches.find(m=>m.division===doubles.id&&m.title.includes("Test Cross-Division Player"));
  const sharedTeam=teamMatches.filter(m=>["m1","m2"].includes(m.team.match)).find(m=>!teamMatches.some(n=>n.court!==m.court&&n.time===m.time));
  assert.ok(sharedTeam);
  const otherCourt=revised.courts.find(c=>c.name!==sharedTeam.court);
  const {data:conflict}=await request(organiserApi,{cookie:organiser,status:422,body:{
    event:id,action:"event-court-place",division:doubles.id,match:sharedDoubles.match,revision:sharedDoubles.revision,
    date:event.draft.date,time:sharedTeam.time,courtId:otherCourt.id,preview:true,
  }});
  assert.match(conflict.error,/player|rest/i);
  assert.ok((await readBoard()).matches.every(m=>m.state==="Upcoming"));
  const role=(status,cookie=organiser,confirmed=true,event=id)=>request(organiserApi,{
    cookie,status,body:{action:"take-harbour-test-role",event,confirmed},
  });
  const publicPage="/events/"+event.slug;
  const playerPage="/passport/entries";
  const captain=()=>request(teamApi+"?event="+id,{cookie:organiser});
  const clockInHtml=(data,time)=>assert.match(data,new RegExp(">"+time+"</time>"));
  await role(422,organiser,false);
  await role(404,cookie);
  await role(404,organiser,true,"ffffeeee-dddd-4ccc-8bbb-aaaaaaaaaaaa");
  await role(200);
  await role(409);
  // The fictional newly created Harbour fixture follows the new staged policy.
  // Real historical Harbour never receives the creation marker.
  const privatePlayer=(await request(playerPage,{cookie:organiser})).data;
  assert.doesNotMatch(privatePlayer,/aria-label="My next match"|My team matches/);
  assert.doesNotMatch((await request(publicPage)).data,/>10:00<\/time>/);
  const scheduleApi="/api/event-studio/schedule";
  const {data:release}=await request(scheduleApi+"?view=publication&event="+id,{cookie:organiser});
  assert.equal(release.stage,"private");
  await request(scheduleApi,{cookie:organiser,body:{event:id,action:"publish-fixtures",revision:release.revision,
    eventRevision:release.eventRevision,publishedRevision:release.publishedRevision,basis:release.basis,confirmed:true}});
  const playerBefore=(await request(playerPage,{cookie:organiser})).data;
  assert.match(playerBefore,/My team matches/);
  assert.match(playerBefore,/<section[^>]*aria-label="My next match"[\s\S]*?>09:20<\/time>/);
  assert.doesNotMatch((await request(playerPage,{cookie})).data,/aria-label="My next match"/);
  clockInHtml(playerBefore,"10:00");
  const captainBefore=(await captain()).data;
  assert.equal(captainBefore.run.viewer.captain,true);
  assert.deepEqual(captainBefore.run.matchDay.rows.map(r=>r.time),["10:00","10:30","11:00"]);
  const publicBefore=(await request(publicPage)).data;
  clockInHtml(publicBefore,"10:00");
  assert.match(publicBefore,/Match-day schedule/);
  await request(teamApi+"?event="+id,{cookie,status:404});
  assert.doesNotMatch((await request(playerPage,{cookie})).data,/My team matches/);
  const anchorTeam=teamMatches.find(m=>m.team.match==="m1");
  const shift={action:"shift-court",event:id,revision:captainBefore.revision,fixture:anchorTeam.team.fixture,match:anchorTeam.team.match,delay:5};
  const {data:{preview:proposed}}=await request(teamApi,{cookie:organiser,body:{...shift,preview:true}});
  assert.equal(proposed.changes.length,3);
  assert.deepEqual((await captain()).data.run.matchDay,captainBefore.run.matchDay);
  assert.doesNotMatch((await request(playerPage,{cookie:organiser})).data,/>10:05<\/time>/);
  assert.doesNotMatch((await request(publicPage)).data,/>10:05<\/time>/);
  await request(teamApi,{cookie:organiser,body:{...shift,confirmed:true,receipt:proposed.receipt}});
  const playerAfter=(await request(playerPage,{cookie:organiser})).data;
  clockInHtml(playerAfter,"10:05");
  assert.match(playerAfter,/Schedule changed/);
  assert.doesNotMatch(playerAfter,/>11:05<\/time>/); // The player is not on the third line.
  const captainAfter=(await captain()).data;
  assert.deepEqual(captainAfter.run.matchDay.rows.map(r=>[r.time,r.previous.time]),[["10:05","10:00"],["10:35","10:30"],["11:05","11:00"]]);
  for(const path of [publicPage,publicPage+"?view=courts"]){
    const {data}=await request(path);
    clockInHtml(data,"10:05");
    clockInHtml(data,"11:05");
    clockInHtml(data,"12:10");
    assert.doesNotMatch(data,/Test Cross-Division Player|Test Metro|Schedule changed|organiser review/);
  }
  const edit=async(showPublicTeamNames)=>{
    const current=(await request("/api/event-studio",{cookie:organiser})).data.events.find(e=>e.id===id);
    return (await request("/api/event-studio",{cookie:organiser,body:{action:"save",id,revision:current.revision,
      draft:{...current.draft,showPublicTeamNames}}})).data.event;
  };
  const publish=updated=>request("/api/event-studio",{cookie:organiser,body:{action:"publish",id,revision:updated.revision}});
  const withNames=await edit(true);
  assert.doesNotMatch((await request(publicPage)).data,/Test Harbour vs Test Metro/);
  await publish(withNames);
  for(const path of [publicPage,publicPage+"?view=courts"]){
    const {data}=await request(path);
    assert.match(data,/Test Harbour vs Test Metro/);
    assert.doesNotMatch(data,/Test Cross-Division Player|Test Harbour Starter|Test Metro Reserve|organiser review/);
  }
  const withoutNames=await edit(false);
  assert.match((await request(publicPage)).data,/Test Harbour vs Test Metro/);
  await publish(withoutNames);
  assert.doesNotMatch((await request(publicPage)).data,/Test Harbour vs Test Metro/);
  const boardAfter=await readBoard();
  assert.deepEqual(boardAfter.matches.filter(m=>!m.team),revised.matches.filter(m=>!m.team));
  console.log("Gate A: one confirmed team delay reaches a signed-in player, captain and signed-out spectator/venue board. Private data and unconfirmed times stay hidden.");
  console.log("Harbour seeder: nine bookings, one shared identity without an account or Passport, scoped atomic setup, safe overlap rejection and an applied singles and doubles delay verified.");
}
