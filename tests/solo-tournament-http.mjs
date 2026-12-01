// Invoked only by the in-memory loopback QA launcher.
export async function verify({assert,request,signIn,entry,closeEntries,event,division,organiser,roles,entryURL,resultURL,actorWithBirth}){
  const captain=(await signIn("captain",roles.captain,2)).cookie;
  const partner=(await signIn("partner",roles.partner,3)).cookie;
  const passport=cookie=>request("/api/passport",{cookie});
  const [a,b]=await Promise.all([passport(captain),passport(partner)]);
  assert.equal(a.data.passport.name,roles.captain);
  assert.equal(b.data.passport.name,roles.partner);
  assert.notEqual(a.data.passport.playerCode,b.data.passport.playerCode);
  assert.match((await request("/passport",{cookie:captain})).data,/Player Passport/);
  assert.match((await request(entryURL(),{cookie:captain})).data,/Open Doubles/);
  await entry(captain,"enter",{},422);
  await entry(captain,"birthDate",{birthDate:"1990-01-01"});
  await entry(partner,"birthDate",{birthDate:"1990-01-02"});
  const {data:{entry:pending}}=await entry(captain,"enter");
  assert.equal(pending.status,"invited");
  await entry(captain,"accept",{invite:pending.invite},409);
  const {data:{entry:confirmed}}=await entry(partner,"accept",{invite:pending.invite});
  assert.equal(confirmed.status,"confirmed");
  assert.equal(confirmed.id,pending.id);
  const again=await signIn("partner",roles.partner,3);
  assert.equal((await passport(again.cookie)).data.passport.playerCode,b.data.passport.playerCode);
  const spare=await actorWithBirth("withdraw","Spare Player",4);
  const {data:{entry:spareEntry}}=await entry(spare,"enter");
  assert.equal((await entry(spare,"withdraw",{id:spareEntry.id})).data.entry.status,"withdrawn");
  console.log("Passed Passport signup, returning identity, birth-date gate, distinct partner acceptance and withdrawal.");

  const query=new URLSearchParams({event:event.id,division:division.id});
  const path="/api/event-studio/run";
  await request(path+"?"+query,{cookie:partner,status:404});
  const get=async()=>(await request(path+"?"+query,{cookie:organiser})).data.run;
  let run=await get();
  assert.equal(run.candidates.length,10);
  assert.ok(run.candidates.some(p=>p.id===confirmed.id));
  async function act(action,extra={},status=200){
    const {data}=await request(path,{cookie:organiser,status,body:{event:event.id,division:division.id,revision:run.revision,action,...extra}});
    if(data.run)run=data.run;
    return data;
  }
  await act("check-in",{ids:run.candidates.map(p=>p.id)});
  await act("lock",{advance:2},409);
  closeEntries();
  await act("lock",{advance:2});
  const courts=["Court 1","Court 2","Court 3","Court 4"];
  await act("schedule",{start:"09:00",minutes:15,courts});
  const first=run.state.matches[0].id;
  const prior=run.revision, move={match:first,court:"Court 4",time:"08:00",minutes:15,shiftLater:false};
  const {preview}=await act("match-court",{...move,preview:true});
  assert.equal(preview[0].after.time,"08:00");
  assert.equal((await get()).revision,prior);
  await act("match-court",{...move,confirmed:true});
  assert.equal(run.state.matches.find(m=>m.id===first).time,"08:00");
  await act("start-match",{match:first});
  await act("lock-knockout",{confirmed:true,mode:"seeded"},422);
  for(const match of run.state.matches)await act("score",{match:match.id,outcome:{kind:"score",a:match.a<match.b?11:6,b:match.a<match.b?6:11}});
  // Seed the known pool winners by giving the lowest-numbered pair in each pool the most seeding points.
  const seedingPoints=Object.fromEntries(run.state.pools.groups.map((group,i)=>[run.state.pairs[Math.min(...group)].id,100-i]));
  await act("lock-knockout",{confirmed:true,mode:"seeded"},422);
  await act("lock-knockout",{confirmed:true,mode:"seeded",seedingPoints});
  assert.deepEqual(run.state.pools.knockout.receipt.byeRecipients.map(x=>x.seed).sort(),[1,2]);
  await act("schedule",{stage:"knockout",start:"15:00",minutes:15,courts});
  for(const {id} of run.state.matches.filter(m=>m.stage==="knockout"))
    await act("score",{match:id,outcome:{kind:"score",a:11,b:7}});
  await request(resultURL(),{status:404});
  assert.ok(!(await request("/passport/entries",{cookie:captain})).data.includes(resultURL()));
  await act("publish",{},422);
  await act("publish",{confirmed:true});
  const final=run.state.matches.at(-1);
  const original=await request(resultURL());
  for(const cookie of [captain,partner]){
    assert.ok((await request("/passport/entries",{cookie})).data.includes(resultURL()));
    assert.ok((await request(entryURL(),{cookie})).data.includes(resultURL()));
  }
  assert.ok(!(await request("/passport/entries",{cookie:spare})).data.includes(resultURL()));
  assert.match(original.data,/Organiser-verified results/);
  function winner(markup){
    return markup.match(/<div class="es-match-winner">.*?<\/div>/s)?.[0];
  }
  const firstWinner=winner(original.data);
  assert.ok(firstWinner,"The public final winner must be visible");
  await act("score",{match:final.id,outcome:{kind:"score",a:7,b:11}},422);
  await act("score",{match:final.id,outcome:{kind:"score",a:7,b:11},reason:"Synthetic signed score slip"});
  assert.equal(run.corrections[0].reason,"Synthetic signed score slip");
  assert.equal(winner((await request(resultURL())).data),firstWinner);
  await act("publish",{confirmed:true});
  const corrected=await request(resultURL());
  assert.ok(winner(corrected.data)&&winner(corrected.data)!==firstWinner);
  assert.doesNotMatch(corrected.data,/solo\.wpu\.test|Synthetic signed score slip|WPU-[A-F0-9]{32}/);
  console.log("Passed scoped Live access, check-in, court move, seeded knockout, verified publication, and audited correction with explicit republication.");
}
