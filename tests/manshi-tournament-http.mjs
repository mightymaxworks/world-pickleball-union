import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { newDivision } from "../src/lib/events/competition.ts";
import { emptyDraft } from "../src/lib/events/model.ts";
import { venueMinute } from "../src/lib/scheduling/court-recommendations.ts";
import { timeMinutes, timeText } from "../src/lib/scheduling/planner.ts";
import { liveKnockoutQualifiers } from "../src/lib/tournaments/live-pools.ts";

const studio="/api/event-studio", runApi=studio+"/run";
const outcome=(match,winner)=>({kind:"score",a:match.a===winner?11:7,b:match.b===winner?11:7});

export async function verifyManshi({request,signIn,organiser,organisation,query,reopen,base,stageOnly=false}) {
  const singles={...newDivision("mens-singles",randomUUID(),[]),name:"Men’s Singles",format:"pools",capacity:8};
  const doubles={...newDivision("doubles",randomUUID(),[singles]),name:"Open Doubles",format:"pools",capacity:8};
  const divisions=[singles,doubles];
  const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const draft={...emptyDraft(),title:stageOnly?"Match Day Test Cup":"Manshi Pilot QA",date,timezone:"Asia/Shanghai",venue:"Test Pavilion",divisions};
  const post=(path,body,status=200)=>request(path,{cookie:organiser,body,status});
  const {data:{event:created}}=await post(studio,{action:"create",organisation,draft},201);
  const {data:{event:control}}=await post(studio,{action:"create",organisation,draft:{...draft,title:"Out of scope QA"}},201);
  const env=globalThis[Symbol.for("__cloudflare-context__")].env;
  assert.notEqual(env.WPU_SINGLES_RUN_ENABLED,"true");
  env.WPU_LIVE_SINGLES_EVENT_ID=created.id;
  const getRun=(event,options)=>runApi+"?"+new URLSearchParams({event,...options});
  const closeoutPath=getRun(created.id,{view:"event-closeout"});
  const closeout=async()=>(await request(closeoutPath,{cookie:organiser})).data.closeout;
  const confirmCloseout=(basis,extra={})=>({action:"sign-event-closeout",event:created.id,basis,confirmed:true,...extra});
  await request(closeoutPath,{status:401});
  const attentionPath=getRun(created.id,{view:"attention"});
  const attention=async()=>(await request(attentionPath,{cookie:organiser})).data.attention;
  await request(attentionPath,{status:401});
  await request(attentionPath,{cookie:organiser,status:409});
  assert.equal((await closeout()).eventBlock,"unpublished");

  await request(getRun(control.id,{entrantKind:"singles"}),{cookie:organiser,status:404});
  await request("/events/"+created.slug,{status:404});
  assert.deepEqual((await request(getRun(created.id,{view:"desk"}),{cookie:organiser})).data.divisions,[]);
  if(!stageOnly&&process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const scheduleRoute=studio+"/schedule";
    const {data:{book,revision}}=await request(scheduleRoute+"?event="+control.id,{cookie:organiser});
    const tomorrow=new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10);
    const sample={...book.plans[0],id:"two-day-qa",name:"Two-day clash check",days:[date,tomorrow],
      windows:[date,tomorrow].flatMap(day=>book.plans[0].courts.map(c=>({date:day,court:c.id,start:540,end:day===date?600:1020}))),
      bookings:[{id:"club-clinic",date,court:"court-1",name:"Club clinic",start:540,minutes:30}]};
    await post(scheduleRoute,{event:control.id,revision,book:{plans:[...book.plans,sample]}});
    const before=(await request(scheduleRoute+"?event="+control.id,{cookie:organiser})).data;
    const {verifyWholeEventPreview}=await import("./manshi-tournament-browser.mjs");
    await verifyWholeEventPreview({base,organiser,title:control.draft.title});
    assert.deepEqual((await request(scheduleRoute+"?event="+control.id,{cookie:organiser})).data,before,"Preview must not write to the draft plan.");
    await request("/events/"+control.slug,{status:404});
  }
  const {data:{event}}=await post(studio,{action:"publish",id:created.id,revision:created.revision});
  await request("/events/"+event.slug);
  assert.deepEqual((await closeout()).divisions.map(d=>d.block),["setup","setup"]);
  const {data:{event:unsupported}}=await post(studio,{action:"create",organisation,draft:{...draft,title:"Unsupported format QA",divisions:[{...doubles,format:"double-elimination"}]}},201);
  await post(studio,{action:"publish",id:unsupported.id,revision:unsupported.revision});
  const {data:{closeout:unsupportedCloseout}}=await request(getRun(unsupported.id,{view:"event-closeout"}),{cookie:organiser});
  assert.equal(unsupportedCloseout.divisions[0].block,"unsupported");
  assert.equal(unsupportedCloseout.basis,null);
  assert.deepEqual((await request(getRun(unsupported.id,{view:"desk"}),{cookie:organiser})).data.divisions,[]);
  if(process.env.WPU_QA_LAUNCH==="1"){
    const {data:{readiness}}=await request(getRun(unsupported.id,{view:"launch"}),{cookie:organiser});
    assert.ok(readiness.blockers.some(text=>text.includes("Double elimination")&&text.includes("can’t run in the Live desk")));
  }
  const registration={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:"organiser@solo.wpu.test",terms:"Fictional pilot only."};
  for(const d of divisions){
    const ids={event:event.id,division:d.id};
    const {data:{setup}}=await post(studio+"/entries",{...ids,action:"save-setup",settings:registration,setupRevision:0,eventRevision:event.revision});
    await post(studio+"/entries",{...ids,action:"open",setupRevision:setup.revision});
  }
  assert.deepEqual((await closeout()).divisions.map(d=>d.block),["roster","roster"]);
  const enter=(who,d,action,extra={},status=200)=>request("/api/events/entries",{cookie:who.cookie,status,
    body:{event:event.slug,division:d.id,action,...extra}});
  const captains=[], partners=[];
  for(let i=0;i<8;i++){
    const captain={...await signIn("manshi-lead-"+i,"Pilot Lead"+i,20+i*2),name:"Pilot Lead"+i};
    const partner={...await signIn("manshi-partner-"+i,"Pilot Partner"+i,21+i*2),name:"Pilot Partner"+i};
    captains.push(captain);partners.push(partner);
    await enter(captain,singles,"birthDate",{birthDate:"1990-01-01"});
    await enter(partner,doubles,"birthDate",{birthDate:"1990-01-01"});
    const {data:{entry:single}}=await enter(captain,singles,"enter");
    assert.equal(single.status,"confirmed");
    const {data:{entry:pair}}=await enter(captain,doubles,"enter");
    assert.ok(pair.invite);
    await enter(partner,doubles,"accept",{invite:pair.invite});
  }
  if(stageOnly){
    const schedule=studio+"/schedule";
    const {data:{book,revision}}=await request(schedule+"?event="+event.id,{cookie:organiser});
    const dayTwo=new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10);
    const courts=[{id:"court-1",name:"Court 1"},{id:"court-2",name:"Court 2"}];
    const plan={...book.plans[0],days:[date,dayTwo],courts,
      windows:[date,dayTwo].flatMap(day=>courts.map(c=>({date:day,court:c.id,start:480,end:1200})))};
    await post(schedule,{event:event.id,revision,book:{plans:[plan,...book.plans.slice(1)]}});
    return {event,divisions,closeEntries:()=>query("UPDATE wpu_event_registration SET closes_at=min(closes_at,unixepoch()-1) WHERE event_id=?",event.id)};
  }
  const options=d=>({division:d.id,entrantKind:d===singles?"singles":"doubles"});
  const desk=await request(getRun(event.id,{view:"desk"}),{cookie:organiser});
  assert.deepEqual(new Set(desk.data.divisions.map(d=>d.entrantKind)),new Set(["singles","doubles"]));
  await request(getRun(event.id,{view:"desk"}),{cookie:captains[0].cookie,status:404});
  const runs=new Map();
  const state=d=>runs.get(d.id).state;
  const board=async()=>(await request(getRun(event.id,{view:"courts"}),{cookie:organiser})).data.slots;
  const load=async d=>runs.set(d.id,(await request(getRun(event.id,options(d)),{cookie:organiser})).data.run);
  async function act(d,action,extra={},status=200){
    const {data}=await post(runApi,{event:event.id,...options(d),revision:runs.get(d.id).revision,action,...extra},status);
    if(data.run)runs.set(d.id,data.run);
    return data;
  }
  for(const d of divisions){
    await load(d);
    const {candidates}=runs.get(d.id);
    assert.equal(candidates.length,8);
    assert.ok(candidates.every(p=>p.label.includes(" / ")===(d===doubles)));
    await act(d,"check-in",{ids:candidates.map(x=>x.id)});
    assert.match((await act(d,"lock",{advance:2},409)).error,/deadline/i);
    // Advance only this fixture's registration deadline, never production data.
    await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",event.id,d.id);
    await act(d,"lock",{advance:2});
    assert.deepEqual(state(d).pools.groups.map(g=>g.length),[4,4]);
    assert.equal(state(d).matches.length,12);
  }
  const courts=["Court 1","Court 2"];
  await act(singles,"schedule",{start:"09:00",minutes:15,courts});
  assert.match((await act(doubles,"schedule",{start:"09:00",minutes:15,courts},422)).error,/overlap|court|player/i);
  await act(doubles,"schedule",{start:"11:00",minutes:15,courts});
  const beforeAttention=await closeout();
  await request(attentionPath,{cookie:captains[0].cookie,status:404});
  const plannedAttention=await attention();
  assert.equal(plannedAttention.conflictCoverage,"not-checked");
  assert.ok(!plannedAttention.items.some(i=>i.lane==="action"),"Upcoming scheduled fixtures are not urgent missing results");
  assert.deepEqual(await closeout(),beforeAttention,"Attention is read only");
  const both=await board();
  assert.equal(both.length,24);
  for(const court of courts)assert.equal(new Set(both.filter(s=>s.court===court).map(x=>x.division)).size,2);
  const adviceRoute=getRun(event.id,{view:"court-recommendations",date,court:"court-2"});
  await request(adviceRoute,{status:401});
  await request(adviceRoute,{cookie:captains[0].cookie,status:404});
  const schedulePath=studio+"/schedule?event="+event.id;
  const {data:scheduleBefore}=await request(schedulePath,{cookie:organiser});
  assert.equal(scheduleBefore.revision,0);
  await post(studio+"/schedule",{event:event.id,revision:0,book:scheduleBefore.book});
  const {data:savedPlan}=await request(schedulePath,{cookie:organiser});
  const {data:advisory}=await request(adviceRoute,{cookie:organiser});
  assert.deepEqual(new Set(advisory.keep.impact.map(m=>m.division)),new Set(divisions.map(d=>d.name)));
  assert.equal(advisory.keep.impact.length,24);
  assert.doesNotMatch(JSON.stringify(advisory),/"players"|"receipt"/);
  const timelineAdvice=getRun(event.id,{view:"court-recommendations",date});
  await request(timelineAdvice,{status:401});
  await request(timelineAdvice,{cookie:captains[0].cookie,status:404});
  const {data:timeline}=await request(timelineAdvice,{cookie:organiser});
  assert.equal(timeline.keep.impact.length,24);
  assert.ok(["Court 1","Court 2"].includes(timeline.court));
  assert.deepEqual(await board(),both,"Advisory reads must not change any bookings.");
  assert.deepEqual((await request(schedulePath,{cookie:organiser})).data,savedPlan);
  // Real Live handlers on a temporary fixture. Shift fixture dates only inside
  // this disposable database so the production clock and safety checks stay active.
  const now=Date.now(), utcHour=new Date(now).getUTCHours(), shift=((10-utcHour+36)%24)-12;
  const zone=shift===0?"UTC":"Etc/GMT"+(shift>0?"-":"+")+Math.abs(shift);
  const local=venueMinute(new Date(now).toISOString(),zone);
  const fixtureDay=local.date, minute=local.minute, fixtureTime=n=>timeText(minute+n);
  const seeded=state(doubles);
  const candidate=seeded.matches.find(m=>[m.a,m.b].some(i=>seeded.pairs[i].label.startsWith(captains[0].name+" / ")));
  const unrelated=seeded.matches.find(m=>![m.a,m.b].some(i=>i===candidate.a||i===candidate.b));
  const fixtureState={...seeded,courtMinutes:{...seeded.courtMinutes,play:24},matches:[
    {...unrelated,court:"Court 1",courtId:"court-1",date:fixtureDay,time:fixtureTime(-20),startedAt:new Date(now-6*60000).toISOString()},
    {...candidate,court:"Court 1",courtId:"court-1",date:fixtureDay,time:fixtureTime(17)},
  ]};
  const previousSingles=state(singles);
  const writeRun=(d,s)=>query("UPDATE wpu_tournament_runs SET revision=revision+1,state_json=? WHERE event_id=? AND division_id=?",
    JSON.stringify(s),event.id,d.id);
  // Inject one known overlap ONLY in this disposable pilot database.
  // The API must expose exact fixture IDs, not infer missing scores or mutate results.
  const overlapA=previousSingles.matches.find(m=>m.court&&m.time&&!m.outcome);
  const overlapB=seeded.matches.find(m=>m.court&&m.time&&!m.outcome);
  assert.ok(overlapA&&overlapB);
  const overlapCourt=savedPlan.book.plans[0].courts.find(c=>c.name===overlapA.court);
  assert.ok(overlapCourt);
  await writeRun(doubles,{...seeded,matches:seeded.matches.map(m=>m.id===overlapB.id?{...m,court:overlapA.court,courtId:overlapCourt.id,date:overlapA.date??date,time:overlapA.time}:m)});
  const overlapCloseout=await closeout(), overlapAttention=await attention();
  assert.equal(overlapAttention.conflictCoverage,"booked-courts-only");
  assert.ok(overlapAttention.items.some(i=>i.reason==="court-conflict"&&i.divisionId===singles.id&&i.matchId===overlapA.id));
  assert.ok(overlapAttention.items.some(i=>i.reason==="court-conflict"&&i.divisionId===doubles.id&&i.matchId===overlapB.id));
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyAttentionBrowser}=await import("./manshi-tournament-browser.mjs");
    const code=overlapAttention.items.find(i=>i.reason==="court-conflict"&&i.divisionId===singles.id&&i.matchId===overlapA.id).matchCode;
    await verifyAttentionBrowser({base,organiser,event:event.id,matchCode:code,taskLabel:"Review overlapping court bookings",panelLabel:"Move match"});
  }
  assert.deepEqual(await closeout(),overlapCloseout,"Court overlap attention is read only");
  await writeRun(doubles,seeded);
  await load(doubles);
  await writeRun(singles,{...previousSingles,matches:[]});
  await writeRun(doubles,fixtureState);
  await query("UPDATE wpu_event_registration SET time_zone=? WHERE event_id=?",zone,event.id);
  const fixturePlan={...savedPlan.book.plans[0],days:[fixtureDay],rules:[],bookings:[],placements:[],
    windows:savedPlan.book.plans[0].courts.map(c=>({date:fixtureDay,court:c.id,start:minute-60,end:minute+100}))};
  await query("UPDATE wpu_event_schedule_drafts SET plan_json=? WHERE event_id=?",JSON.stringify({plans:[fixturePlan]}),event.id);
  await load(doubles);
  const estimate=(minutes)=>post(runApi,{event:event.id,action:"event-court-estimate",id:doubles.id+":"+unrelated.id,revision:runs.get(doubles.id).revision,minutes});
  await estimate(29);
  await load(doubles);
  assert.ok(state(doubles).matches.find(m=>m.id===unrelated.id).estimatedFinishAt);
  const suggest={event:event.id,action:"event-court-suggestion",kind:"early",
    move:{id:doubles.id+":"+candidate.id,date:fixtureDay,courtId:"court-2",time:fixtureTime(12)}};
  const getReview=async()=>(await post(runApi,{...suggest,preview:true})).data.preview;
  const liveOriginal=await board(), firstReview=await getReview();
  assert.equal(firstReview.changes.length,1);
  assert.deepEqual(await board(),liveOriginal);
  await post(runApi,{...suggest,confirmed:true,receipt:firstReview.receipt},422);
  await estimate(28);
  await post(runApi,{...suggest,confirmed:true,receipt:firstReview.receipt,allPlayersAgreed:true},409);
  const secondReview=await getReview();
  await post(runApi,{...suggest,confirmed:true,receipt:secondReview.receipt,allPlayersAgreed:true});
  assert.deepEqual((await board()).filter(m=>m.id!==suggest.move.id),liveOriginal.filter(m=>m.id!==suggest.move.id));
  await load(doubles);
  const protectedStart=state(doubles).matches.find(m=>m.id===candidate.id).walkoverNotBefore;
  assert.deepEqual([protectedStart.date,protectedStart.time],[fixtureDay,fixtureTime(17)]);
  assert.match((await act(doubles,"score",{match:candidate.id,outcome:{kind:"walkover",winner:"a"}},422)).error,/original booked start/i);
  // This is a newly created synthetic event, not the historical Manshi Cup.
  // A confirmed internal move is private until the organiser releases fixtures.
  assert.doesNotMatch((await request("/passport/entries",{cookie:captains[0].cookie})).data,/Schedule update/);
  const {data:release}=await request(studio+"/schedule?view=publication&event="+event.id,{cookie:organiser});
  assert.equal(release.stage,"private");
  await post(studio+"/schedule",{event:event.id,action:"publish-fixtures",revision:release.revision,
    eventRevision:release.eventRevision,publishedRevision:release.publishedRevision,basis:release.basis,confirmed:true});
  const playerView=await request("/passport/entries",{cookie:captains[0].cookie});
  assert.match(playerView.data,/Schedule update/);
  const auditUpdate=(await query("SELECT detail_json FROM wpu_tournament_run_audit WHERE event_id=? AND json_extract(detail_json,'$.receipt')=?",event.id,secondReview.receipt)).map(r=>JSON.parse(r.detail_json));
  assert.deepEqual(auditUpdate[0].notices[0].entries,[seeded.pairs[candidate.a].id,seeded.pairs[candidate.b].id]);
  await post(runApi,{...suggest,confirmed:true,receipt:secondReview.receipt,allPlayersAgreed:true},409);
  await writeRun(doubles,fixtureState);
  const sameTime={...suggest,kind:"same-time",move:{...suggest.move,time:fixtureTime(17)}};
  const {data:{preview:swapReview}}=await post(runApi,{...sameTime,preview:true});
  await post(runApi,{...sameTime,confirmed:true,receipt:swapReview.receipt});
  const swapped=(await board()).find(m=>m.id===suggest.move.id);
  assert.deepEqual([swapped.court,swapped.time],["Court 2",fixtureTime(17)]);
  console.log("Live court recovery passed with an ETA, stale review, early consent, walkover protection, Passport update, and a same-time move.");
  const officialPath=studio+"/official";
  const official=await signIn("court-official","Court Official QA",39);
  const [{id:reporterId,code:passport}]=await query(`SELECT a.id,p.public_player_code AS code FROM wpu_accounts a
    JOIN wpu_auth_emails e ON e.account_id=a.id JOIN wpu_player_profiles p ON p.person_id=a.person_id
    WHERE e.email_normalized='court-official@solo.wpu.test'`);
  const [{code:playerPassport}]=await query(`SELECT p.public_player_code AS code FROM wpu_event_entries t JOIN wpu_player_profiles p ON p.person_id=t.lead_id
    WHERE t.id=?`,seeded.pairs[candidate.a].id);
  const candidateFixture={...fixtureState.matches[1],court:"Court 2",courtId:"court-2",time:fixtureTime(-3)};
  await writeRun(doubles,{...fixtureState,matches:[fixtureState.matches[0],candidateFixture]});
  await load(doubles);
  await request(officialPath,{status:401});
  await act(doubles,"official-assign",{match:candidate.id,playerCode:playerPassport},422);
  await act(doubles,"official-assign",{match:candidate.id,playerCode:passport});
  const watch=async(cookie=official.cookie)=>(await request(officialPath,{cookie})).data.fixtures;
  assert.deepEqual(await watch(captains[0].cookie),[]);
  const detail=async()=>(await watch())[0];
  assert.equal((await detail()).status,"upcoming");
  assert.doesNotMatch(JSON.stringify(await watch()),/assignedBy|actor_account_id|public_player_code/);
  const submitOfficial=async(action,extra={},status=200,cookie=official.cookie)=>{
    const {revision}=await detail();
    return (await request(officialPath,{cookie,status,body:{event:event.id,division:doubles.id,match:candidate.id,revision,action,...extra}})).data;
  };
  await submitOfficial("start-match",{},404,captains[0].cookie);
  await submitOfficial("official-flag",{flag:"player-missing"});
  assert.equal((await detail()).flag,"player-missing");
  await submitOfficial("official-report",{outcome:{kind:"walkover",winner:"a"},receipt:randomUUID()},422);
  if(process.env.WPU_QA_OFFICIAL_BROWSER==="1"||process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyOfficialScoring}=await import("./official-reporting-browser.mjs");
    await verifyOfficialScoring({base,cookie:official.cookie});
  }else{
    await submitOfficial("start-match");
    await submitOfficial("official-finish");
  }
  assert.equal((await detail()).status,"court-free");
  const matches=async()=>(await request(getRun(event.id,{view:"schedule"}),{cookie:organiser})).data.matches;
  assert.equal((await matches()).find(m=>m.id===suggest.move.id).state,"Awaiting score");
  const flaggedAttention=await attention();
  assert.ok(flaggedAttention.items.some(i=>i.matchId===candidate.id&&i.reason==="official-flag"),"Official flag stays actionable until resolved: "+JSON.stringify(flaggedAttention));
  await load(doubles);
  await act(doubles,"official-clear-flag",{match:candidate.id});
  const finishedAttention=await attention();
  assert.ok(finishedAttention.items.some(i=>i.matchId===candidate.id&&i.reason==="finished-without-result"),"Finished match has exact attention action after clearing flag: "+JSON.stringify(finishedAttention));
  const beforeReport=await detail();
  const scoreResult={kind:"score",a:11,b:7}, first={outcome:scoreResult,receipt:randomUUID()};
  await submitOfficial("official-report",first);
  assert.equal((await detail()).status,"reported");
  assert.ok((await attention()).items.some(i=>i.matchId===candidate.id&&i.reason==="official-report"),"Reported result has exact attention action");
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const before=await closeout(), code=(await attention()).items.find(i=>i.matchId===candidate.id&&i.reason==="official-report").matchCode;
    const {verifyAttentionBrowser}=await import("./manshi-tournament-browser.mjs");
    await verifyAttentionBrowser({base,organiser,event:event.id,matchCode:code});
    assert.deepEqual(await closeout(),before,"Opening and closing attention panels must not write");
  }
  await load(doubles);
  assert.equal(state(doubles).matches.find(m=>m.id===candidate.id).outcome,undefined,"Unverified result must not affect competition state.");
  assert.equal(state(doubles).matches.find(m=>m.id===candidate.id).finishedAt,beforeReport.finishedAt);
  await act(doubles,"score",{match:candidate.id,outcome:scoreResult},409);
  await act(doubles,"official-return",{match:candidate.id,receipt:first.receipt,reason:"Check the first game."});
  assert.equal((await detail()).note,"Check the first game.");
  await submitOfficial("official-report",first,409);
  const retry={outcome:scoreResult,receipt:randomUUID()};
  await submitOfficial("official-report",retry);
  const acceptedRevision=(await detail()).revision;
  await submitOfficial("official-report",{...retry,revision:acceptedRevision-1});
  assert.equal((await detail()).revision,acceptedRevision,"Retry should not write twice.");
  await load(doubles);
  await act(doubles,"score",{match:candidate.id,officialReceipt:retry.receipt});
  assert.equal((await detail()).status,"verified");
  assert.deepEqual((await detail()).outcome,scoreResult);
  assert.equal((await detail()).finishedAt,beforeReport.finishedAt,"Desk verification must not restart the rest clock.");
  await submitOfficial("official-report",retry);
  const reports=await query(`SELECT actor_account_id FROM wpu_tournament_run_audit WHERE event_id=? AND division_id=?
    AND json_extract(detail_json,'$.kind')='official-report'`,event.id,doubles.id);
  assert.deepEqual(reports.map(r=>r.actor_account_id),[reporterId,reporterId]);
  console.log("Officials pilot passed: assigned-only access, court release, report return, retry protection and desk verification.");
  await writeRun(singles,previousSingles);
  await writeRun(doubles,seeded);
  await query("UPDATE wpu_event_registration SET time_zone=? WHERE event_id=?",draft.timezone,event.id);
  await load(singles);await load(doubles);
  await query("DELETE FROM wpu_event_schedule_drafts WHERE event_id=?",event.id);
  const sharedSingles=state(singles).pairs.findIndex(p=>p.label===captains[0].name);
  const sharedDoubles=state(doubles).pairs.findIndex(p=>p.label.startsWith(captains[0].name+" / "));
  const samePlayer=(d,i)=>state(d).matches.find(m=>[m.a,m.b].includes(i));
  const singleMatch=samePlayer(singles,sharedSingles), pairMatch=samePlayer(doubles,sharedDoubles);
  assert.ok(singleMatch&&pairMatch);
  const move={match:pairMatch.id,court:"Court 2",time:"13:00",minutes:15,shiftLater:false};
  assert.match((await act(doubles,"match-court",{...move,court:"Court 3",time:singleMatch.time,preview:true},422)).error,/player/i);
  const {preview}=await act(doubles,"match-court",{...move,preview:true});
  assert.ok(preview.length);
  assert.deepEqual(await board(),both,"Preview must not write to the booking board.");
  await act(doubles,"match-court",move,422);
  await act(doubles,"match-court",{...move,confirmed:true});
  assert.ok((await board()).some(x=>x.division===doubles.id&&x.time==="13:00"));
  const orderedCourt=(entries,court)=>entries.filter(x=>x.court===court).sort((a,b)=>a.time.localeCompare(b.time));
  const firstCourt=orderedCourt(await board(),"Court 1");
  const inPlay=firstCourt[0], anchor=firstCourt[1];
  assert.equal(inPlay.division,singles.id);
  if(process.env.WPU_QA_LAUNCH==="1"){
    const scoped=getRun(event.id,{view:"launch"});
    const launch=async()=>(await request(scoped,{cookie:organiser})).data.readiness;
    const record=(readiness,steps)=>post(runApi,{event:event.id,action:"save-rehearsal",basis:readiness.basis,steps});
    const confirm=(readiness,status)=>post(runApi,{event:event.id,action:"confirm-launch",basis:readiness.basis,launchBasis:readiness.launchBasis,confirmed:true},status);
    const first=state(singles).matches.find(m=>m.id===inPlay.id.split(":")[1]);
    const before=await board();
    await request(scoped,{cookie:captains[0].cookie,status:404});
    assert.match((await act(singles,"start-match",{match:first.id},409)).error,/Complete the rehearsal/);
    assert.match((await act(singles,"score",{match:first.id,outcome:outcome(first,first.a)},409)).error,/Complete the rehearsal/);
    const readiness=await launch();
    assert.deepEqual(readiness.checks,{draw:false,courts:false,score:false});
    await confirm(readiness,409);
    if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
      const {verifyGuidedLaunch}=await import("./manshi-tournament-browser.mjs");
      await verifyGuidedLaunch({base,organiser,title:draft.title});
    }else{
      await record(readiness,["draw","courts","score"]);
      await confirm(await launch(),200);
    }
    assert.equal((await launch()).confirmed,true);
    assert.deepEqual(await board(),before,"Launch review must not start a match or change any court booking.");
    await query("UPDATE wpu_studio_events SET draft_json=json_set(draft_json,'$.title',?) WHERE id=?", "Copy typo corrected",event.id);
    assert.equal((await launch()).confirmed,true,"Title edits do not require a repeat rehearsal.");
    await query("UPDATE wpu_studio_events SET draft_json=json_set(draft_json,'$.timezone','UTC') WHERE id=?",event.id);
    const stale=await launch();
    assert.deepEqual(stale.checks,{draw:false,courts:false,score:true});
    assert.equal(stale.confirmed,false);
    await confirm(readiness,409);
    await act(singles,"start-match",{match:first.id},409);
    await query("UPDATE wpu_studio_events SET draft_json=? WHERE id=?",JSON.stringify(draft),event.id);
    assert.equal((await launch()).confirmed,true);
    console.log("Launch gate blocked direct starts and scores, kept practice out of the real schedule, and rejected stale checks.");
  }
  await act(singles,"start-match",{match:inPlay.id.split(":")[1]});
  if(process.env.WPU_QA_LAUNCH==="1"){
    assert.equal((await request(getRun(event.id,{view:"launch"}),{cookie:organiser})).data.readiness.active,true);
  }
  const delay={action:"event-court-delay",event:event.id,anchor:anchor.id,minutes:5};
  await request(runApi,{body:{...delay,preview:true},status:401});
  await request(runApi,{cookie:captains[0].cookie,body:{...delay,preview:true},status:404});
  await post(runApi,{...delay,anchor:inPlay.id,preview:true},422);
  const original=await board();
  const {data:{preview:impact}}=await post(runApi,{...delay,preview:true});
  assert.deepEqual(new Set(impact.changes.map(c=>c.division)),new Set(divisions.map(d=>d.id)));
  assert.deepEqual(impact.changes.map(c=>c.id),orderedCourt(original,"Court 1").slice(1).map(c=>c.id));
  assert.deepEqual(await board(),original,"An event delay preview must leave every booking unchanged.");
  await post(runApi,{...delay,receipt:impact.receipt},422);
  await act(doubles,"match-court",{...move,time:"13:05",confirmed:true});
  const before=await board();
  await post(runApi,{...delay,confirmed:true,receipt:impact.receipt},409);
  assert.deepEqual(await board(),before,"Any intervening division change invalidates the entire preview.");
  const {data:{preview:fresh}}=await post(runApi,{...delay,preview:true});
  const confirmation={...delay,confirmed:true,receipt:fresh.receipt};
  const results=await Promise.all([0,1].map(async()=>{
    const response=await fetch(base+runApi,{method:"POST",headers:{Origin:base,Cookie:organiser,"Content-Type":"application/json"},body:JSON.stringify(confirmation)});
    return response.status;
  }));
  assert.deepEqual(results.sort(),[200,409],"Only one organiser can apply the same event delay.");
  const updated=await board(), times=new Map(fresh.changes.map(c=>[c.id,c.after]));
  assert.deepEqual(updated,before.map(m=>({...m,time:times.get(m.id)??m.time})),
    "Exactly the reviewed matches moved across both divisions. Other courts and the match in play are untouched.");
  const audit=await query("SELECT division_id,detail_json FROM wpu_tournament_run_audit WHERE event_id=? AND json_extract(detail_json,'$.receipt')=?",event.id,fresh.receipt);
  assert.deepEqual(new Set(audit.map(row=>row.division_id)),new Set(divisions.map(d=>d.id)));
  await reopen();
  assert.deepEqual(await board(),updated);
  for(const d of divisions)await load(d);
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyGuidedWorkspace,verifyManshiBrowser}=await import("./manshi-tournament-browser.mjs");
    await verifyGuidedWorkspace({base,organiser,title:draft.title,unsupportedTitle:unsupported.draft.title});
    await verifyManshiBrowser({base,organiser,title:draft.title});
    for(const d of divisions)await load(d);
  }
  const fallbackBefore=await board(), last=orderedCourt(fallbackBefore,"Court 1").at(-1);
  const venueCourts=["Court 1","Court 2","Court 3"].map((name,i)=>({id:"court-"+(i+1),name}));
  const venue={id:"live",name:"Manshi court hours",days:[date],courts:venueCourts,
    windows:venueCourts.map(c=>({date,court:c.id,start:480,end:1200})),
    bookings:[{id:"venue-hold",name:"Venue reservation",date,court:"court-1",start:timeMinutes(last.time)+15,minutes:10}],
    rules:[],placements:[]};
  const savePlan=(revision,plan=venue)=>post(studio+"/schedule",{event:event.id,eventRevision:event.revision,revision,book:{plans:[plan]}});
  await savePlan(0);
  const blockedDelay={...delay,anchor:last.id};
  const blocked=async()=>(await post(runApi,{...blockedDelay,preview:true},422)).data;
  const optionsFor=(result,kind)=>result.alternatives.find(a=>a.option.kind===kind);
  const suggested=await blocked();
  assert.match(suggested.error,/reserved/i);
  const later=optionsFor(suggested,"same-court"), swapCourt=optionsFor(suggested,"other-court");
  assert.ok(later&&swapCourt,"A venue reservation should yield a checked later start and a checked court switch.");
  assert.ok(later.option.minutes>blockedDelay.minutes);
  assert.notEqual(swapCourt.option.court,last.court);
  assert.equal(swapCourt.changes[0].beforeCourt,last.court);
  assert.equal(swapCourt.changes[0].afterCourt,swapCourt.option.court);
  assert.deepEqual(await board(),fallbackBefore,"Suggestions are read-only.");
  const confirmAlternative=(choice,extra={},status=200)=>post(runApi,{...blockedDelay,confirmed:true,
    destination:choice.option.court,minutes:choice.option.minutes,receipt:choice.receipt,...extra},status);
  await confirmAlternative(swapCourt,{minutes:swapCourt.option.minutes+1},409);
  await savePlan(1);
  await confirmAlternative(swapCourt,{},409);
  assert.deepEqual(await board(),fallbackBefore,"The entire option expires when the saved venue plan changes.");
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyManshiBrowser}=await import("./manshi-tournament-browser.mjs");
    await verifyManshiBrowser({base,organiser,title:draft.title,expectAlternatives:true});
    assert.deepEqual(await board(),fallbackBefore,"Reviewing an alternative in the browser does not apply it.");
  }
  await savePlan(2,{...venue,windows:venue.windows.map(w=>({...w,end:timeMinutes(last.time)+(w.court==="court-1"?25:15)}))});
  assert.deepEqual((await blocked()).alternatives,[],"Closing times and the reservation can rule out every checked option.");
  assert.deepEqual(await board(),fallbackBefore);
  await savePlan(3);
  const checked=optionsFor(await blocked(),"other-court");
  await confirmAlternative(checked);
  assert.deepEqual(await board(),fallbackBefore.map(m=>m.id===last.id?{...m,court:checked.option.court,time:checked.changes[0].after}:m));
  await reopen();
  for(const d of divisions)await load(d);
  const nextDay=new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10);
  const multiCourt={id:"court-4",name:"Court 4"};
  const multi={...venue,days:[date,nextDay],courts:[...venue.courts,multiCourt],windows:[
    ...venue.windows,...[...venue.courts,multiCourt].map(c=>({date:nextDay,court:c.id,start:480,end:1200}))]};
  await savePlan(4,multi);
  const schedule=async()=>(await request(getRun(event.id,{view:"schedule"}),{cookie:organiser})).data;
  const initialSchedule=await schedule();
  assert.deepEqual(initialSchedule.days,[date,nextDay]);
  assert.ok(initialSchedule.courts.some(c=>c.id===multiCourt.id));
  await request(getRun(event.id,{view:"schedule"}),{cookie:captains[0].cookie,status:404});
  const choices=divisions.map(d=>initialSchedule.matches.filter(m=>m.division===d.id&&m.movable&&m.time).at(-1));
  const place=(item,extra,status=200)=>post(runApi,{event:event.id,action:"event-court-place",division:item.division,
    match:item.match,revision:item.revision,courtId:multiCourt.id,date:nextDay,...extra},status);
  for(const [i,item] of choices.entries()){
    const time=i===0?"09:00":"10:00";
    if(i===1)assert.match((await place(item,{time:"09:00",preview:true},422)).data.error,/court is occupied/i);
    await place(item,{time,courtId:"missing-id",preview:true},422);
    const input={time,preview:true};
    const {data:review}=await place(item,input);
    assert.equal(review.preview[0].after.courtId,multiCourt.id);
    assert.equal(review.preview[0].after.date,nextDay);
    assert.equal((await schedule()).matches.find(m=>m.id===item.id).day,date);
    await place(item,{time,confirmed:true},409);
    await place(item,{time,receipt:review.receipt,confirmed:true});
  }
  const booked=await schedule();
  assert.deepEqual(booked.matches.filter(m=>m.day===nextDay&&m.courtId===multiCourt.id).map(m=>m.division).sort(),divisions.map(d=>d.id).sort());
  await post(studio+"/schedule",{event:event.id,eventRevision:event.revision,revision:5,book:{plans:[{...multi,
    courts:multi.courts.filter(c=>c.id!==multiCourt.id),windows:multi.windows.filter(w=>w.court!==multiCourt.id)}]}},409);
  const renamed={...multi,courts:multi.courts.map(c=>c.id===multiCourt.id?{...c,name:"Centre Court"}:c)};
  await savePlan(5,renamed);
  await reopen();
  const renamedBoard=await schedule();
  assert.ok(renamedBoard.matches.filter(m=>m.day===nextDay).every(m=>m.courtId===multiCourt.id&&m.court==="Centre Court"));
  const movedSlot=renamedBoard.matches.find(m=>m.id===choices[0].id);
  const {data:{preview:dayImpact}}=await post(runApi,{...delay,anchor:movedSlot.id,preview:true});
  assert.deepEqual(dayImpact.changes.map(c=>c.id).sort(),choices.map(c=>c.id).sort());
  assert.deepEqual(await schedule(),renamedBoard,"A day-two delay never writes to day one.");
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyManshiScheduleBrowser}=await import("./manshi-tournament-browser.mjs");
    await verifyManshiScheduleBrowser({base,organiser,title:draft.title,nextDay,court:multiCourt.id});
  }
  const handoffBoard=await schedule();
  const multiMoves=choices.map((item,i)=>({id:item.id,date:nextDay,courtId:multiCourt.id,time:i?"13:15":"12:15"}));
  const handoff={event:event.id,action:"event-court-plan",basis:handoffBoard.basis,moves:multiMoves};
  assert.match(handoff.basis,/^[a-f0-9]{64}$/);
  await request(runApi,{cookie:captains[0].cookie,body:{...handoff,preview:true},status:404});
  await post(runApi,{...handoff,confirmed:true},422);
  const busySlot=handoffBoard.matches.find(m=>m.state==="In play");
  await post(runApi,{...handoff,preview:true,moves:[{...multiMoves[0],id:busySlot.id},multiMoves[1]]},422);
  const conflict={...handoff,moves:[multiMoves[0],{...multiMoves[1],time:multiMoves[0].time}]};
  await post(runApi,{...conflict,preview:true},422);
  assert.deepEqual(await schedule(),handoffBoard,"Invalid batches make no changes.");
  const swaps=multiMoves.map((m,i)=>({...m,time:handoffBoard.matches.find(o=>o.id===multiMoves[1-i].id).time}));
  const {data:{preview:swapPreview}}=await post(runApi,{...handoff,moves:swaps,preview:true});
  assert.equal(swapPreview.changes.length,2,"A valid exchange is checked against the final batch, not intermediate court occupancy.");
  assert.deepEqual(await schedule(),handoffBoard);
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyEventCourtHandoff}=await import("./manshi-tournament-browser.mjs");
    await verifyEventCourtHandoff({base,organiser,title:draft.title,moves:multiMoves});
  }
  const {data:{preview:handoffReview}}=await post(runApi,{...handoff,preview:true});
  assert.deepEqual(new Set(handoffReview.changes.map(m=>m.division)),new Set(divisions.map(d=>d.id)));
  assert.ok(handoffReview.changes.every(m=>m.before?.date===nextDay&&m.after.date===nextDay&&m.after.court==="Centre Court"));
  assert.deepEqual(await schedule(),handoffBoard,"Review in Live is read-only.");
  await post(runApi,{...handoff,confirmed:true,receipt:handoffReview.receipt,moves:[multiMoves[0],{...multiMoves[1],time:"13:20"}]},409);
  assert.deepEqual(await schedule(),handoffBoard,"Changing one move invalidates the whole receipt.");
  const command={...handoff,confirmed:true,receipt:handoffReview.receipt};
  const concurrent=await Promise.all([0,1].map(async()=>{
    const response=await fetch(base+runApi,{method:"POST",headers:{Origin:base,Cookie:organiser,"Content-Type":"application/json"},body:JSON.stringify(command)});
    return response.status;
  }));
  assert.deepEqual(concurrent.sort(),[200,409],"A reviewed cross-division plan can be applied only once.");
  const applied=await schedule();
  assert.deepEqual(applied.matches.map(({revision,...m})=>m),handoffBoard.matches.map(({revision,...m})=>({...m,time:multiMoves.find(p=>p.id===m.id)?.time??m.time})));
  assert.equal((await query("SELECT count(*) AS n FROM wpu_tournament_run_audit WHERE event_id=? AND json_extract(detail_json,'$.kind')='event-court-plan'",event.id))[0].n,2);
  await reopen();
  assert.deepEqual(await schedule(),applied,"The confirmed schedule survives reopening the database.");
  const lateAfter={...delay,anchor:multiMoves[0].id,minutes:5};
  const {data:{preview:lateReview}}=await post(runApi,{...lateAfter,preview:true});
  assert.equal(lateReview.changes.length,2);
  await post(runApi,{...lateAfter,confirmed:true,receipt:lateReview.receipt});
  const delayed=await schedule();
  assert.equal(delayed.matches.find(m=>m.id===multiMoves[0].id)?.time,"12:20");
  assert.equal(delayed.matches.find(m=>m.id===multiMoves[1].id)?.time,"13:20");
  assert.deepEqual(delayed.matches.find(m=>m.id===busySlot.id)?.state,"In play");

  for(const d of divisions)await load(d);
  const finals=new Map();
  const fakeBasis="0".repeat(64);
  assert.deepEqual((await closeout()).divisions.map(d=>d.block),["scores","scores"]);
  await request(closeoutPath,{cookie:captains[0].cookie,status:404});
  await request(runApi,{cookie:captains[0].cookie,body:confirmCloseout(fakeBasis),status:404});
  await post(runApi,confirmCloseout(fakeBasis),409);
  for(const d of divisions){
    let lockedPoolCheck;
    await act(d,"publish",{confirmed:true},422);
    await act(d,"lock-knockout",{confirmed:true},422);
    for(const m of state(d).matches){
      if(!m.startedAt)await act(d,"start-match",{match:m.id});
      await act(d,"score",{match:m.id,outcome:outcome(m,Math.min(m.a,m.b))});
    }
    if(d===singles){
      const sorted=[...state(d).pools.groups[0]].sort((a,b)=>a-b);
      const [runnerUp,third]=sorted.slice(1,3);
      const deciding=state(d).matches.find(m=>[m.a,m.b].includes(runnerUp)&&[m.a,m.b].includes(third));
      const qualifiers=()=>liveKnockoutQualifiers(state(d)).map(q=>q.pair);
      assert.ok(qualifiers().includes(runnerUp)&&!qualifiers().includes(third));
      await act(d,"score",{match:deciding.id,outcome:outcome(deciding,third),reason:"Verified pool score slip"});
      assert.ok(qualifiers().includes(third)&&!qualifiers().includes(runnerUp));
      lockedPoolCheck={id:deciding.id,third,runnerUp};
    }
    assert.equal((await closeout()).divisions.find(x=>x.id===d.id).block,"draw");
    await act(d,"lock-knockout",{confirmed:true});
    await act(d,"schedule",{stage:"knockout",start:d===singles?"15:00":"17:00",date:nextDay,minutes:15,courts});
    const knockout=state(d).matches.filter(m=>m.stage==="knockout");
    assert.equal(knockout.length,3);
    for(const [number,{id}] of knockout.entries()){
      const m=state(d).matches.find(x=>x.id===id);
      await act(d,"start-match",{match:id});
      if(d===singles&&number===0&&process.env.WPU_QA_MANSHI_BROWSER==="1"){
        const {verifyKnockoutTiming}=await import("./manshi-tournament-browser.mjs");
        await verifyKnockoutTiming({base,organiser,title:draft.title,match:state(d).matches.find(x=>x.id===id),timezone:event.draft.timezone});
      }
      await act(d,"score",{match:id,outcome:outcome(m,m.a)});
    }
    if(lockedPoolCheck){
      const pool=state(d).matches.find(m=>m.id===lockedPoolCheck.id);
      const before=structuredClone(state(d));
      await act(d,"score",{match:pool.id,outcome:outcome(pool,lockedPoolCheck.runnerUp),reason:"Would change played knockout qualification"},409);
      assert.deepEqual(state(d),before);
      const reviewRevision=runs.get(d.id).revision, reviewedPublic=runs.get(d.id).publishedRevision;
      const reviewProposal={match:pool.id,outcome:outcome(pool,lockedPoolCheck.runnerUp),reason:"Original scorecard needs official review"};
      await request(runApi,{cookie:captains[0].cookie,body:{...reviewProposal,action:"request-score-review",event:event.id,division:d.id,entrantKind:"singles",revision:reviewRevision},status:404});
      await act(d,"request-score-review",{...reviewProposal,reason:""},422);
      await act(d,"request-score-review",reviewProposal);
      assert.equal(runs.get(d.id).revision,reviewRevision);
      assert.equal(runs.get(d.id).publishedRevision,reviewedPublic);
      assert.deepEqual(state(d),before);
      const [receipt]=runs.get(d.id).scoreReviewRequests;
      assert.equal(receipt.match,pool.id);
      assert.equal(receipt.reason,reviewProposal.reason);
      assert.deepEqual(receipt.previous,pool.outcome);
      assert.deepEqual(receipt.proposed,reviewProposal.outcome);
      await act(d,"request-score-review",reviewProposal);
      await load(d);
      assert.equal(runs.get(d.id).scoreReviewRequests.length,1,"Identical retries retain the same request.");
      assert.equal(runs.get(d.id).scoreReviewRequests[0].id,receipt.id);
      assert.equal(runs.get(d.id).revision,reviewRevision);
      const fixed=pool.a===lockedPoolCheck.third?{kind:"score",a:11,b:6}:{kind:"score",a:6,b:11};
      await act(d,"score",{match:pool.id,outcome:fixed,reason:"Same qualifier scorecard correction"});
      assert.deepEqual(state(d).matches.filter(m=>m.stage==="knockout"),before.matches.filter(m=>m.stage==="knockout"));
      assert.deepEqual(state(d).pools.knockout,before.pools.knockout);
      assert.deepEqual(state(d).matches.find(m=>m.id===pool.id).outcome,fixed);
    }
    finals.set(d.id,state(d).matches.at(-1));
    await request("/events/"+event.slug+"/results/"+d.id,{status:404});
    assert.equal((await closeout()).divisions.find(x=>x.id===d.id).block,"publish");
    await act(d,"publish",{},422);
    await act(d,"publish",{confirmed:true});
    const {data:result}=await request("/events/"+event.slug+"/results/"+d.id);
    assert.match(result,/Organiser-verified results/);
    assert.doesNotMatch(result,/Event signed off|sign-off receipt|wpu_event_closeouts/);
    if(d===singles)assert.equal((await closeout()).basis,null,"One of two divisions is not enough to close the event.");
    assert.match(result,new RegExp(state(d).pairs[finals.get(d.id).a].label.split(" / ")[0]));
  }
  const edition=async d=>(await query("SELECT public_json,public_revision FROM wpu_tournament_runs WHERE event_id=? AND division_id=?",event.id,d.id))[0];
  const exportPath=(d,file)=>getRun(event.id,{...options(d),view:"export",file});
  await request(exportPath(singles,"json"),{status:401});
  await request(exportPath(singles,"json"),{cookie:captains[0].cookie,status:404});
  const {data:firstCsv}=await request(exportPath(singles,"csv"),{cookie:organiser});
  assert.match(firstCsv,/Men’s Singles/);
  assert.match(firstCsv,new RegExp(nextDay));
  const {data:initialAudit}=await request(exportPath(singles,"json"),{cookie:organiser});
  assert.equal(initialAudit.verifiedRevision,runs.get(singles.id).publishedRevision);
  assert.equal(initialAudit.verifiedResults.matches.length,15);
  assert.equal(initialAudit.publications.length,1);
  assert.ok(initialAudit.corrections.some(c=>c.reason==="Verified pool score slip"));
  assert.doesNotMatch(JSON.stringify(initialAudit),/actor_account|organiser@solo|birthDate/);
  const publicSingles=await edition(singles), publicDoubles=await edition(doubles), final=finals.get(singles.id);
  const ready=await closeout();
  assert.equal(ready.status,"ready");
  await post(runApi,confirmCloseout(ready.basis,{confirmed:false}),422);
  // Two organiser tabs submit the same review. Only one can sign that edition.
  const submissions=await Promise.all([1,2].map(()=>fetch(base+runApi,{method:"POST",headers:{cookie:organiser,
    origin:base,"content-type":"application/json"},body:JSON.stringify(confirmCloseout(ready.basis))})));
  assert.deepEqual(submissions.map(r=>r.status).sort(),[200,409]);
  const signed=await closeout();
  assert.equal(signed.status,"closed");
  assert.equal(signed.receipt.edition,1);
  assert.equal(signed.receipt.divisions.length,2);
  await post(runApi,confirmCloseout(ready.basis),409);
  assert.deepEqual(await edition(singles),publicSingles);
  assert.deepEqual(await edition(doubles),publicDoubles);

  const oldChampion=captains.find(x=>x.name===state(singles).pairs[final.a].label);
  assert.ok(oldChampion);
  const records=async who=>(await request("/api/passport",{cookie:who.cookie})).data.passport.sportingRecord.records;
  const originalRecords=await records(oldChampion);
  assert.equal(originalRecords.length,2,"A player who enters both divisions gets two results.");
  assert.equal(originalRecords.find(r=>r.revision===publicSingles.public_revision&&!r.partner).placement.place,1);
  assert.ok((await records(partners[captains.indexOf(oldChampion)])).some(r=>r.partner===oldChampion.name));
  await act(singles,"score",{match:final.id,outcome:outcome(final,final.b)},422);
  await act(singles,"score",{match:final.id,outcome:outcome(final,final.b),reason:"Verified final score slip"});
  const pending=await closeout();
  assert.equal(pending.status,"needs-review");
  assert.equal(pending.basis,null);
  assert.equal(pending.divisions.find(d=>d.id===singles.id).block,"correction");
  assert.deepEqual(pending.receipt,signed.receipt);

  assert.deepEqual(await edition(singles),publicSingles);
  assert.equal((await request(exportPath(singles,"csv"),{cookie:organiser})).data,firstCsv);
  const {data:draftAudit}=await request(exportPath(singles,"json"),{cookie:organiser});
  assert.equal(draftAudit.verifiedRevision,initialAudit.verifiedRevision);
  assert.equal(draftAudit.verifiedResults.final.winner,final.a);
  assert.equal(draftAudit.corrections.at(-1).revision,draftAudit.liveRevision);
  assert.ok(draftAudit.liveRevision>draftAudit.verifiedRevision);

  assert.deepEqual(await records(oldChampion),originalRecords);
  await reopen();
  await load(singles);
  assert.equal(runs.get(singles.id).corrections[0].reason,"Verified final score slip");
  await act(singles,"publish",{confirmed:true});
  const newEdition=await edition(singles);
  const republished=await closeout();
  assert.equal(republished.status,"needs-review");
  assert.ok(republished.basis);
  assert.notEqual(republished.basis,ready.basis);
  await post(runApi,confirmCloseout(ready.basis),409);

  assert.equal(JSON.parse(newEdition.public_json).final.winner,final.b);
  const {data:finalAudit}=await request(exportPath(singles,"json"),{cookie:organiser});
  assert.equal(finalAudit.verifiedResults.final.winner,final.b);
  assert.equal(finalAudit.publications.at(-1).replaces,initialAudit.verifiedRevision);
  assert.notEqual((await request(exportPath(singles,"csv"),{cookie:organiser})).data,firstCsv);
  assert.doesNotMatch((await request(exportPath(singles,"csv"),{cookie:organiser})).data,/score slip/);
  if(process.env.WPU_QA_MANSHI_BROWSER==="1"){
    const {verifyManshiCloseout}=await import("./manshi-tournament-browser.mjs");
    const stateBeforeBrowser=structuredClone(state(singles)),revisionBeforeBrowser=runs.get(singles.id).revision;
    await verifyManshiCloseout({base,organiser,title:draft.title,slug:event.slug,division:singles.id,scoreReview:runs.get(singles.id).scoreReviewRequests[0]});
    await load(singles);
    assert.deepEqual(state(singles),stateBeforeBrowser,"Browser review intake does not alter the sporting state.");
    assert.equal(runs.get(singles.id).revision,revisionBeforeBrowser);
    assert.ok(runs.get(singles.id).scoreReviewRequests.some(item=>item.reason==="Phone QA review request"));
  }else await post(runApi,confirmCloseout(republished.basis));
  const second=await closeout();
  assert.equal(second.status,"closed");
  assert.equal(second.receipt.edition,2);
  assert.equal(second.receipt.divisions.find(d=>d.id===singles.id).verifiedRevision,newEdition.public_revision);
  assert.equal(second.receipt.divisions.find(d=>d.id===doubles.id).verifiedRevision,publicDoubles.public_revision);
  assert.equal((await query("SELECT count(*) AS n FROM wpu_event_closeouts WHERE event_id=?",event.id))[0].n,2);
  assert.deepEqual(await edition(singles),newEdition);


  assert.equal((await records(oldChampion)).find(r=>!r.partner).placement.place,2);
  assert.deepEqual(await edition(doubles),publicDoubles);
  delete env.WPU_LIVE_SINGLES_EVENT_ID;
  await request(getRun(event.id,options(singles)),{cookie:organiser,status:404});
  await request("/events/"+event.slug+"/results/"+singles.id);
  console.log("Manshi acceptance passed: atomic rehearsal handoff, event-scoped singles, both pools + knockout divisions, partner confirmation, shared courts, atomic delay, checked alternatives, two-day placement, stable court rename and stale preview rejection, changed qualifier, verified finals, audited republication and Passport records.");
}
