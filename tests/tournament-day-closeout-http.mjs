import assert from "node:assert/strict";

export async function verifyTournamentDayCloseout({request,live,runs,organiser,outsider,event,teamDivision,divisions,query}){
  const api="/api/event-studio/run";
  const results=d=>"/events/"+event.slug+"/results/"+d.id;
  const closeout=async()=> (await request(api+"?"+new URLSearchParams({event:event.id,view:"event-closeout"}),{cookie:organiser})).data.closeout;
  const download=(d,file,options={})=>request(api+"?"+new URLSearchParams({event:event.id,division:d.id,view:"export",file,
    entrantKind:d.kind==="singles"?"singles":"doubles"}),{cookie:organiser,...options});
  const score=(a,b)=>({kind:"score",a,b});

  for(const d of divisions){
    await request(results(d),{status:404});
    await live(d,"publish",{confirmed:true},422);
    for(const m of runs.get(d.id).state.matches){
      if(!m.outcome)await live(d,"score",{match:m.id,outcome:score(11,6)});
    }
    await live(d,"publish",{confirmed:true});
    assert.match((await request(results(d))).data,/Organiser-verified results/);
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

  // Record the current product stop explicitly. A private verified champion is not a public result
  // and must not allow a signed closeout of the whole programme.
  await request(results(teamDivision),{status:404});
  const result=await closeout();
  assert.equal(result.status,"blocked");
  assert.equal(result.basis,null);
  assert.equal(result.receipt,null);
  assert.deepEqual(result.divisions.filter(d=>d.block!==null).map(d=>[d.id,d.block]),[[teamDivision.id,"unsupported"]]);
  await request(api,{cookie:organiser,status:409,body:{event:event.id,action:"sign-event-closeout",confirmed:true,basis:"0".repeat(64)}});
  console.log("Tournament day: individual publications, audited republication, exports and no ranking awards verified.");
  console.log("Release blocker: the verified team champion has no public results or event sign-off path.");
}
