import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {newDivision} from "../src/lib/events/competition.ts";
import {emptyDraft} from "../src/lib/events/model.ts";
import {defaultPlan} from "../src/lib/scheduling/planner.ts";
import {clubRules,newFixture,suggestLineup} from "../src/lib/team-events/fixture.ts";
import {deserializePrivateRun} from "../src/lib/team-events/private-run.ts";

// Five-day actual HTTP acceptance. All identities and native D1 data are local.
export async function verifyTeamScale({request,signIn,organiser,organisation,query,reopen,clockControl,base,enableTestEvent}){
  assert.match(base,/^http:\/\/localhost:\d+$/);
  const pools=process.env.WPU_QA_TEAM_SCALE_FORMAT==="pools";
  const format=pools?"pools-knockout":"single-elimination";
  const names=Array.from({length:32},(_,i)=>"Fictional Club "+String(i+1).padStart(2,"0"));
  const rules={...clubRules(),courtCount:8,maxRoster:3};
  const days=Array.from({length:5},(_,i)=>new Date(Date.now()+(2+i)*86400000).toISOString().slice(0,10));
  const division={...newDivision("team",randomUUID(),[]),name:pools?"32 Team Pools":"32 Team Elimination",format:pools?"pools":"single-elimination",capacity:32};
  const studio="/api/event-studio",api=studio+"/private-team";
  const {data:{event:created}}=await request(studio,{cookie:organiser,status:201,body:{action:"create",organisation,draft:{...emptyDraft(),title:"Isolated 32 Team Scale QA "+(pools?"Pools":"Elimination"),date:days[0],timezone:"UTC",venue:"Fictional Scale Courts",divisions:[division]}}});
  assert.ok(!["6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","efe4f8c4-dbef-4cef-9dcb-8b04e924d732"].includes(created.id));
  enableTestEvent(created.id);
  const event=created;
  const courts=Array.from({length:8},(_,i)=>({id:"court-"+(i+1),name:"Court "+(i+1)}));
  const opening=[483,540,540,540,1231],closing=[1200,1200,1200,1200,1430];
  const plan={...defaultPlan(days[0]),days,courts,windows:days.flatMap((date,i)=>courts.map(c=>({date,court:c.id,start:opening[i],end:closing[i]}))),
    bookings:[{id:"reserved-practice",name:"Reserved practice",date:days[0],court:courts[0].id,start:483,minutes:50}],
    // Team line rules are saved in the private team desk; this venue plan owns court hours only.
    rules:[]};
  let revision=0,run;
  const get=async()=>({data:{revision,run}}=await request(api+"?event="+event.id,{cookie:organiser}));
  async function cmd(action,extra={},cookie=organiser,status=200){
    const {data}=await request(api,{cookie,status,body:{event:event.id,revision,action,...extra}});
    if(status===200)({revision,run}=data);
    return data;
  }
  // Match the existing organiser lifecycle: save team setup while the programme is private.
  await cmd("create",{format,teamNames:names,rules,thirdPlace:true});
  await request(studio,{cookie:organiser,body:{action:"publish",id:event.id,revision:event.revision}});
  await request(studio+"/schedule",{cookie:organiser,body:{event:event.id,revision:0,book:{plans:[plan]}}});
  await get();
  const captains=new Map();
  for(const [i,name] of names.entries()){
    const {invite}=await cmd("invite",{team:name});
    assert.match(invite,/^[a-f0-9]{48}$/);
    for(let j=0;j<3;j++){
      const alias="team-scale-"+i+"-"+j;
      const {cookie}=await signIn(alias,"Scale Athlete "+(i*3+j+1),30+i*3+j);
      await query("UPDATE wpu_persons SET birth_date='1985-01-10' WHERE id=(SELECT a.person_id FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?)",alias+"@solo.wpu.test");
      await cmd("join",{team:name,invite},cookie);
      if(j===0)captains.set(name,cookie);
    }
    await get();
    const team=run.teams.find(t=>t.name===name);
    await cmd("captain",{team:name,player:team.members[0].id});
    await cmd("check-in",{team:name});
  }
  assert.equal(run.teams.reduce((n,t)=>n+t.registered,0),96);
  await cmd("lock-registration");
  assert.equal(run.fixtures.length,pools?112:16);
  assert.equal(run.bracket.length,pools?8:32);
  await cmd("advance",{},organiser,409);
  await cmd("publish-results",{confirmed:true},organiser,409);
  await reopen();await get();
  const {chromium}=await import("playwright");
  const browser=await chromium.launch({headless:true});
  try{
    for(const width of [390,1440]){
      const context=await browser.newContext({viewport:{width,height:850}});
      try{
        const split=organiser.indexOf("=");
        await context.addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
        const page=await context.newPage();
        await page.goto(base+"/event-studio?event="+event.id);
        const day=page.getByRole("button",{name:"Event day",exact:true});
        if(await day.isVisible())await day.click();
        if(width<640)await page.getByLabel("View",{exact:true}).selectOption("draw");
        else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Draw/}).click();
        const ladder=page.getByRole("region",{name:"Team knockout bracket",exact:true});
        await ladder.waitFor();
        assert.equal(await ladder.locator(".es-ladder-match").count(),pools?8:32);
        const firstRound=ladder.getByRole("region",{name:pools?"Quarterfinals":"Round of 32",exact:true});
        assert.equal(await firstRound.locator(".es-ladder-match").count(),pools?4:16);
        await ladder.getByRole("button",{name:"Final",exact:true}).click();
        assert.equal(await ladder.getByRole("region",{name:"Final",exact:true}).getAttribute("data-current"),"true");
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false,"No document overflow at "+width);
        console.log("32-team draw browser verified at "+width+" px.");
      }finally{await context.close();}
    }
  }finally{await browser.close();}
  const stages=pools?["pool","pool","quarter","semi","final"]:["round-of-32","round-of-16","quarter","semi","final"],counts=pools?[64,48,4,2,2]:[16,8,4,2,2];
  const expectedTies=pools?120:32,expectedLines=expectedTies*3;
  const allSlots=[],at=(day,minute)=>new Date(Date.parse(days[day]+"T00:00:00Z")+minute*60000).toISOString();
  let concurrent=false;
  for(const [day,stage] of stages.entries()){
    assert.equal(run.phase,stage);
    const round=f=>Number(f.label.match(/Round (\d+)/)?.[1]);
    const fixtures=run.fixtures.filter(f=>f.stage===stage&&(!pools||stage!=="pool"||(day===0?round(f)<=4:round(f)>4))).sort((a,b)=>stage==="pool"?round(a)-round(b):0);
    assert.equal(fixtures.length,counts[day]);
    const slots=[];
    for(const f of fixtures){
      await get();
      const sides=Object.fromEntries(f.teams.map((name,i)=>[i?"b":"a",{name,players:run.teams.find(t=>t.name===name).members}]));
      const state=newFixture(rules,sides);
      for(const side of ["a","b"]){
        const lineup=suggestLineup(state,side);
        assert.ok(lineup);
        await cmd("submit-lineup",{fixture:f.id,lineup},captains.get(sides[side].name));
      }
      await get();
      await cmd("lock-lineups",{fixture:f.id});
      if(day===0&&slots.length===0){
        // The operator must be able to choose a saved venue day without using an API.
        const chooser=await chromium.launch({headless:true});
        try{
          const width=pools?1440:390;
          const context=await chooser.newContext({viewport:{width,height:850}});
          const split=organiser.indexOf("=");
          await context.addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
          const page=await context.newPage();
          await page.goto(base+"/event-studio?event="+event.id);
          const dayMode=page.getByRole("button",{name:"Event day",exact:true});
          if(await dayMode.isVisible())await dayMode.click();
          if(width<640)await page.getByLabel("View",{exact:true}).selectOption("draw");
          else await page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:/^Draw/}).click();
          const desk=page.getByRole("region",{name:"Private team tournament desk"});
          await desk.getByRole("button",{name:"Open "+f.teams.join(" vs "),exact:true}).click();
          const select=desk.getByLabel("Event day for this tie");
          await select.selectOption(days[day]);
          assert.equal(await select.locator("option").count(),5);
          await desk.getByRole("button",{name:"Find courts",exact:true}).click();
          await page.getByText("Courts allocated.",{exact:true}).waitFor();
        }finally{await chooser.close();}
        await get();
      }else await cmd("schedule",{fixture:f.id,day,start:opening[day]});
      const saved=run.fixtures.find(row=>row.id===f.id);
      for(const slot of saved.slots){
        const booking=saved.courts[slot.id];
        assert.equal(booking.day,day);
        assert.ok(booking.start>=opening[day]&&booking.start+booking.minutes<=closing[day]);
        assert.ok(day!==0||booking.court!==1||booking.start>=533,"Venue reservation overlap");
        const players=["a","b"].flatMap(side=>saved.lineups[side][slot.id]);
        slots.push({fixture:f.id,match:slot.id,players,...booking});
      }
    }
    if(day===0)assert.ok(slots.some(slot=>slot.start<540),"Early venue window used");
    if(day===4)assert.ok(slots.every(slot=>slot.start>=1231),"Late venue window used");
    allSlots.push(...slots);
    for(const a of slots)for(const b of slots){
      if(a===b)continue;
      const overlap=a.start<b.start+b.minutes&&b.start<a.start+a.minutes;
      if(a.court===b.court)assert.equal(overlap,false,"Court collision");
      if(a.players.some(p=>b.players.includes(p)))
        assert.ok(a.start>=b.start+b.minutes+rules.rest||b.start>=a.start+a.minutes+rules.rest,"Player rest violation");
      if(a.fixture!==b.fixture&&overlap)concurrent=true;
    }
    // Drive actual starts and finishes in chronological order, including concurrent ties.
    const timeline=slots.flatMap(slot=>[{slot,minute:slot.start,start:true},{slot,minute:slot.start+slot.minutes,start:false}])
      .sort((a,b)=>a.minute-b.minute||Number(a.start)-Number(b.start));
    for(const item of timeline){
      clockControl.set(at(day,item.minute));
      const {fixture,match}=item.slot;
      await cmd(item.start?"start":"score",{fixture,match,...(item.start?{}:{outcome:{kind:"score",a:11,b:5}})});
    }
    for(const f of fixtures)await cmd("verify",{fixture:f.id});
    assert.ok(fixtures.every(f=>run.fixtures.find(row=>row.id===f.id).verified));
    await reopen();await get();
    console.log("32-team scale day "+(day+1)+": "+stage+" / "+fixtures.length+" verified ties, "+slots.length+" audited lines.");
    if(day<4&&!(pools&&day===0))await cmd("advance");
    if(pools&&day===0)await cmd("advance",{},organiser,409);
  }
  assert.ok(concurrent,"Prove simultaneous ties rather than serial score entry");
  assert.equal(allSlots.length,expectedLines);
  assert.equal(run.fixtures.length,expectedTies);
  assert.ok(run.champion);
  assert.equal(run.fixtures.filter(f=>f.placement==="third-place"&&f.verified).length,1);
  const result="/events/"+event.slug+"/results/"+division.id;
  await request(result,{status:404});
  await cmd("publish-results",{confirmed:true});
  await reopen();await get();
  const {data:markup}=await request(result);
  assert.ok(markup.includes(run.champion));
  assert.match(markup,/Team champion/);
  const {data:report}=await request(api+"?"+new URLSearchParams({event:event.id,view:"export",file:"json"}),{cookie:organiser});
  assert.equal(report.verifiedResults.ties.length,expectedTies);
  assert.equal(report.verifiedResults.ties.flatMap(t=>t.matches).length,expectedLines);
  const [db]=await query("SELECT COUNT(*) AS n,MAX(length(CAST(state_json AS BLOB))) AS bytes FROM wpu_private_team_editions WHERE event_id=?",event.id);
  assert.ok(db.n>400);
  assert.ok(db.bytes<1800000,"Conservative snapshot size safety budget");
  const [latest]=await query("SELECT state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",event.id);
  const saved=deserializePrivateRun(latest.state_json);
  assert.equal(saved.publicTeamResult.champion,run.champion);
  assert.equal(saved.registration.length,32);
  assert.equal(saved.tournament.fixtures.length,expectedTies);
  console.log("Five-day native D1: 32 teams, 96 Passport players, "+expectedTies+" verified ties, "+expectedLines+" lines, 8 courts, bronze, publication, "+db.n+" revisions, max snapshot "+db.bytes+" bytes.");
}
