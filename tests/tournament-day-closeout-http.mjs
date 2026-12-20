import assert from "node:assert/strict";

export async function verifyTournamentDayCloseout({request,live,runs,organiser,outsider,event,teamDivision,divisions,query,cmd,getRun,fixture,publishedChampion,sharedEntrant,base}){
  const api="/api/event-studio/run";
  const results=d=>"/events/"+event.slug+"/results/"+d.id;
  const closeout=async()=> (await request(api+"?"+new URLSearchParams({event:event.id,view:"event-closeout"}),{cookie:organiser})).data.closeout;
  const download=(d,file,options={})=>request(api+"?"+new URLSearchParams({event:event.id,division:d.id,view:"export",file,
    entrantKind:d.kind==="singles"?"singles":"doubles"}),{cookie:organiser,...options});
  const receipt=(n,options={})=>request(api+"?"+new URLSearchParams({event:event.id,view:"event-closeout",receipt:String(n)}),{cookie:organiser,...options});
  const score=(a,b)=>({kind:"score",a,b});

  for(const d of divisions){
    await request(results(d),{status:404});
    await live(d,"publish",{confirmed:true},422);
    for(const m of runs.get(d.id).state.matches){
      if(!m.outcome)await live(d,"score",{match:m.id,outcome:score(11,6)});
    }
    await live(d,"publish",{confirmed:true});
    const publicMarkup=(await request(results(d))).data;
    assert.match(publicMarkup,/Organiser-verified results/);
    assert.match(publicMarkup,/aria-label="Share verified results"/);
    assert.match(publicMarkup,/Create podium image/);
    assert.match(publicMarkup,/data-place="1"/);
    assert.match(publicMarkup,/Official WPU ranking points are not calculated by this pilot/);
    await download(d,"json",{cookie:outsider,status:404});
    const {data:csv}=await download(d,"csv");
    assert.match(csv,/Verified revision.*Recorded start \(UTC\)/);
    assert.equal(csv.trim().split("\n").length,1+runs.get(d.id).state.matches.length);
  }

  const doubles=divisions.find(d=>d.kind==="doubles");
  const match=runs.get(doubles.id).state.matches[0];
  const before=(await download(doubles,"json")).data;
  const oldScore=score(11,6), corrected=score(7,11);
  assert.deepEqual(before.verifiedResults.matches.find(m=>m.id===match.id).outcome,oldScore);
  await live(doubles,"score",{match:match.id,outcome:corrected,reason:"Test scorecard correction"});
  const unverified=(await download(doubles,"json")).data;
  assert.equal(unverified.verifiedRevision,before.verifiedRevision);
  assert.deepEqual(unverified.verifiedResults,before.verifiedResults);
  assert.equal((await closeout()).divisions.find(d=>d.id===doubles.id).block,"correction");
  await live(doubles,"publish",{confirmed:true});
  const after=(await download(doubles,"json")).data;
  assert.deepEqual(after.verifiedResults.matches.find(m=>m.id===match.id).outcome,corrected);
  assert.equal(after.publications.at(-1).replaces,before.verifiedRevision);
  assert.equal(after.corrections.at(-1).reason,"Test scorecard correction");
  assert.match((await request(results(doubles))).data,/Organiser-verified results/);
  const awards=await query(`SELECT COUNT(*) AS n FROM wpu_tournament_run_audit WHERE event_id=? AND action='publish'
    AND json_type(detail_json,'$.provisional') IS NOT NULL`,event.id);
  assert.equal(awards[0].n,0,"The fictional event did not issue ranking awards.");

  const teamApi="/api/event-studio/private-team";
  const teamExport=(file,options={})=>request(teamApi+"?"+new URLSearchParams({event:event.id,view:"export",file}),{cookie:organiser,...options});
  const sign=(basis,status=200)=>request(api,{cookie:organiser,status,body:{event:event.id,action:"sign-event-closeout",confirmed:true,basis}});
  await request(results(teamDivision),{status:404});
  await teamExport("json",{status:404});
  const beforeTeam=(await closeout());
  assert.equal(beforeTeam.status,"blocked");
  assert.equal(beforeTeam.basis,null);
  assert.deepEqual(beforeTeam.divisions.filter(d=>d.block!==null).map(d=>[d.id,d.block]),[[teamDivision.id,"publish"]]);
  await sign("0".repeat(64),409);
  await cmd("publish-results",{},organiser,422);
  const browserPublication=process.env.WPU_QA_HARBOUR_STUDIO_BROWSER==="1";
  const publishTeam=async(champion,corrected=false)=>{
    if(!browserPublication){await cmd("publish-results",{confirmed:true});return;}
    const {verifyTeamOverviewPublication}=await import("./private-team-setup-browser.mjs");
    await verifyTeamOverviewPublication({base,event,auth:organiser,division:teamDivision,champion,width:corrected?1440:390,corrected});
    await getRun();
  };
  await publishTeam(publishedChampion);
  const championPodium=markup=>markup.match(/<article class="wp-podium-position" data-place="1">.*?<\/article>/s)?.[0];
  const verifyChampion=(markup,champion)=>{
    const podium=championPodium(markup);
    assert.ok(podium,"The team category champion podium must be present");
    assert.match(podium,/Team champion/);
    const title=podium.match(/<div class="wp-podium-team">.*?<strong>([^<]+)<\/strong>/s)?.[1];
    assert.equal(title,champion,"The exact champion team must appear in first place");
    assert.match(podium,/class="wp-podium-team-mark" aria-hidden="true"><svg/);
    assert.doesNotMatch(podium,/<img|wp-podium-roster/,"A public podium must not expose private team portraits or rosters");
  };
  const teamPublic=await request(results(teamDivision));
  verifyChampion(teamPublic.data,publishedChampion);
  assert.match(teamPublic.data,/aria-label="Share verified results"/);
  assert.match(teamPublic.data,/Create podium image/);
  assert.match(teamPublic.data,/<summary>View standings<\/summary>/);
  assert.match(teamPublic.data,/<th scope="col">Points<\/th>/);
  assert.match(teamPublic.data,/This test result does not award WPU ranking points/);
  assert.ok((await request("/events/"+event.slug)).data.includes(results(teamDivision)));
  assert.ok(!teamPublic.data.includes("Taylor Testreserve"));
  const firstTeam=(await teamExport("json")).data;
  assert.equal(firstTeam.verifiedResults.ties.length,9);
  assert.equal(firstTeam.verifiedResults.champion,publishedChampion);
  assert.ok(!JSON.stringify(firstTeam).includes("inviteDigest"));
  assert.ok(!JSON.stringify(firstTeam).includes("Taylor Testreserve"));
  assert.equal((await teamExport("csv")).data.trim().split("\n").length,46);
  await teamExport("json",{cookie:outsider,status:404});
  const signable=await closeout();
  assert.equal(signable.status,"ready");
  await receipt(1,{status:409});
  const firstReceipt=(await sign(signable.basis)).data.closeout.receipt;
  assert.equal(firstReceipt.edition,1);
  assert.equal(firstReceipt.divisions.length,3);
  assert.deepEqual((await receipt(1)).data,{event:event.id,...firstReceipt});
  await receipt(1,{cookie:outsider,status:404});
  await receipt(1,{cookie:undefined,status:401});
  const staleBasis=signable.basis;
  await getRun();
  // A completed knockout makes this pool correction unsafe. Exercise only
  // the existing team review authority; do not create an individual verdict
  // or let a review request override any played fixture.
  const contested=fixture("A3"), beforePool=structuredClone(contested.scores.m1);
  const beforeFinal=structuredClone(fixture("F1"));
  const reviewReason="Late pool scorecard would change played qualifiers";
  const {run:{pending}}=await cmd("correct-score",{fixture:contested.id,match:"m1",outcome:score(9,11),reason:reviewReason});
  assert.equal(pending.fixture,contested.id);
  assert.equal(pending.slot,"m1");
  assert.equal(pending.reason,reviewReason);
  assert.ok(pending.changesDraw&&pending.blocked);
  assert.deepEqual(fixture(contested.id).scores.m1,beforePool);
  assert.deepEqual(fixture("F1"),beforeFinal);
  await cmd("resolve-correction",{accept:false,note:"Outsider may not decide"},outsider,404);
  await cmd("resolve-correction",{accept:false,note:" "},organiser,422);
  await cmd("resolve-correction",{accept:true,note:"Cannot change already played qualifiers"},organiser,409);
  await cmd("publish-results",{confirmed:true},organiser,409);
  await sign(staleBasis,409);
  await receipt(1,{status:409});
  assert.deepEqual((await teamExport("json")).data.verifiedResults,firstTeam.verifiedResults);
  verifyChampion((await request(results(teamDivision))).data,publishedChampion);
  const decision="Keep the played draw and the verified public edition";
  const {run:{lastCorrection}}=await cmd("resolve-correction",{accept:false,note:decision});
  assert.deepEqual(lastCorrection,{reason:reviewReason,decision:"dismissed",note:decision});
  assert.deepEqual(fixture(contested.id).scores.m1,beforePool);
  assert.deepEqual(fixture("F1"),beforeFinal);
  const [decisionAudit]=await query("SELECT actor_account_id,action,state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",event.id);
  const [publisher]=await query("SELECT actor_account_id FROM wpu_private_team_editions WHERE event_id=? AND action='publish-results' ORDER BY revision DESC LIMIT 1",event.id);
  assert.equal(decisionAudit.actor_account_id,publisher.actor_account_id);
  assert.equal(decisionAudit.action,"resolve-correction");
  assert.deepEqual(JSON.parse(decisionAudit.state_json).lastCorrection,lastCorrection);
  await cmd("resolve-correction",{accept:false,note:decision},organiser,409);
  assert.deepEqual((await teamExport("json")).data.verifiedResults,firstTeam.verifiedResults);
  verifyChampion((await request(results(teamDivision))).data,publishedChampion);

  const final=fixture("F1"),newChampion=final.teams[1];
  await cmd("correct-score",{fixture:final.id,match:"m1",outcome:score(8,11),reason:"Corrected signed final scorecard"});
  assert.equal((await closeout()).status,"needs-review");
  assert.equal((await closeout()).divisions.find(d=>d.id===teamDivision.id).block,"correction");
  await cmd("publish-results",{confirmed:true},organiser,409);
  await sign(staleBasis,409);
  await receipt(1,{status:409});
  verifyChampion((await request(results(teamDivision))).data,publishedChampion);
  assert.deepEqual((await teamExport("json")).data.verifiedResults,firstTeam.verifiedResults);
  await cmd("verify",{fixture:final.id});
  await publishTeam(newChampion,true);
  verifyChampion((await request(results(teamDivision))).data,newChampion);
  const correctedTeam=(await teamExport("json")).data;
  assert.equal(correctedTeam.publications.at(-1).replaces,firstTeam.verifiedResults.revision);
  assert.equal(correctedTeam.corrections.at(-1).reason,"Corrected signed final scorecard");
  assert.equal(correctedTeam.verifiedResults.champion,newChampion);
  const second=(await closeout());
  assert.equal(second.status,"needs-review");
  const signed=(await sign(second.basis)).data.closeout;
  assert.equal(signed.status,"closed");
  assert.equal(signed.receipt.edition,2);
  assert.equal(signed.receipt.divisions.find(d=>d.id===teamDivision.id).verifiedRevision,correctedTeam.verifiedResults.revision);
  await receipt(1,{status:409});
  assert.deepEqual((await receipt(2)).data,{event:event.id,...signed.receipt});
  const {data:{passport}}=await request("/api/passport",{cookie:sharedEntrant});
  assert.deepEqual(passport.sportingRecord,{records:[],seasons:[]});
  console.log("Tournament day: team, singles and doubles publication, audited republication, private exports and two event sign-off editions verified. No official rankings or Passport sporting records were generated.");
}
