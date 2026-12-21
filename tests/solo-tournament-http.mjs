// Invoked only by the in-memory loopback QA launcher.
export async function verify({assert,request,signIn,entry,closeEntries,event,division,organiser,roles,entryURL,resultURL,actorWithBirth,editions}){
  const captain=(await signIn("captain",roles.captain,2)).cookie;
  const partner=(await signIn("partner",roles.partner,3)).cookie;
  const passport=cookie=>request("/api/passport",{cookie});
  const [a,b]=await Promise.all([passport(captain),passport(partner)]);
  assert.equal(a.data.passport.name,roles.captain);
  assert.equal(b.data.passport.name,roles.partner);
  assert.notEqual(a.data.passport.playerCode,b.data.passport.playerCode);
  assert.match((await request("/passport",{cookie:captain})).data,/Player Passport/);
  assert.match((await request(entryURL(),{cookie:captain})).data,/Mixed Doubles/);
  assert.deepEqual(a.data.passport.sportingRecord,{records:[],seasons:[]});
  await request("/api/passport",{status:401});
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
  const scheduleMarkup=async cookie=>(await request("/passport/entries",{cookie})).data.match(/<section class="es-player-match".*?<\/section>/s)?.[0].replace(/<!--.*?-->/g,"");
  const pairIndex=run.state.pairs.findIndex(p=>p.id===confirmed.id);
  const upcoming=run.state.matches.filter(m=>m.a===pairIndex||m.b===pairIndex).sort((a,b)=>a.time.localeCompare(b.time))[0];
  assert.equal(await scheduleMarkup(captain),undefined,"A private booking must not reach the player");
  const scheduleApi="/api/event-studio/schedule";
  const {data:{book,revision}}=await request(scheduleApi+"?event="+event.id,{cookie:organiser});
  // This isolated fixture exercises four courts and early/late correction paths.
  const plan=book.plans[0];
  plan.courts=courts.map((name,i)=>({id:"court-"+(i+1),name}));
  plan.windows=plan.days.flatMap(date=>plan.courts.map(c=>({date,court:c.id,start:0,end:1440})));
  await request(scheduleApi,{cookie:organiser,body:{event:event.id,revision,book}});
  const {data:release}=await request(scheduleApi+"?view=publication&event="+event.id,{cookie:organiser});
  assert.equal(release.stage,"private");
  await request(scheduleApi,{cookie:organiser,body:{event:event.id,action:"publish-fixtures",revision:release.revision,
    eventRevision:release.eventRevision,publishedRevision:release.publishedRevision,basis:release.basis,confirmed:true}});
  const initialCard=await scheduleMarkup(captain);
  assert.ok(initialCard?.includes(upcoming.time+" · "+upcoming.court),initialCard??"No upcoming match card");
  assert.equal(await scheduleMarkup(partner),initialCard);
  assert.equal(await scheduleMarkup(spare),undefined);
  assert.equal(await scheduleMarkup(),undefined);
  const playerCopy=(await request(path+"?"+query+"&view=rehearsal",{cookie:organiser})).data.snapshot;
  const playerMove={sourceRevision:playerCopy.revision,batch:{slots:[{match:upcoming.id,court:"Court 4",time:"07:20"}]}};
  await act("rehearsal-courts",{...playerMove,preview:true});
  assert.equal(await scheduleMarkup(captain),initialCard);
  await act("rehearsal-courts",{...playerMove,confirmed:true});
  const updatedCard=await scheduleMarkup(captain);
  assert.match(updatedCard,/07:20 · Court 4/);
  assert.equal(await scheduleMarkup(partner),updatedCard);
  const first=run.state.matches[0].id;
  const prior=run.revision, move={match:first,court:"Court 4",time:"08:00",minutes:15,shiftLater:false};
  const {preview}=await act("match-court",{...move,preview:true});
  assert.equal(preview[0].after.time,"08:00");
  assert.equal((await get()).revision,prior);
  await act("match-court",{...move,confirmed:true});
  assert.equal(run.state.matches.find(m=>m.id===first).time,"08:00");
  await act("start-match",{match:first});
  const finished=run.state.matches[1].id;
  const champion=run.state.pairs.findIndex(p=>p.id===confirmed.id);
  const winsFor=(a,b)=>a===champion||b!==champion&&a<b;
  const poolOutcome=({a,b})=>winsFor(a,b)?{kind:"score",a:11,b:6}:{kind:"score",a:6,b:11};
  await act("score",{match:finished,outcome:poolOutcome(run.state.matches[1])});
  const snapshotURL=path+"?"+query+"&view=rehearsal";
  await request(snapshotURL,{cookie:partner,status:404});
  const capture=async()=>(await request(snapshotURL,{cookie:organiser})).data.snapshot;
  const snapshot=await capture();
  assert.equal(snapshot.revision,run.revision);
  assert.deepEqual(snapshot.state,run.state);
  assert.ok(snapshot.state.matches.find(m=>m.id===first).startedAt);
  assert.ok(snapshot.state.matches.find(m=>m.id===finished).outcome);
  const destination=(match,time)=>({match,court:"Court 4",time});
  const moves=[destination(run.state.matches[2].id,"12:00"),destination(run.state.matches[3].id,"12:30")];
  await act("rehearsal-courts",{sourceRevision:snapshot.revision,batch:{slots:[...moves,destination(first,"12:45")]},confirmed:true},422);
  await act("rehearsal-courts",{sourceRevision:snapshot.revision,batch:{slots:[destination(finished,"12:45")]},confirmed:true},422);
  await act("rehearsal-courts",{sourceRevision:snapshot.revision,batch:{slots:moves}},422);
  const previewed=await act("rehearsal-courts",{sourceRevision:snapshot.revision,batch:{slots:moves},preview:true});
  assert.equal(previewed.preview.length,2);
  assert.deepEqual(await get(),run);
  // Another organiser could record an outcome between copying and applying.
  await act("score",{match:first,outcome:poolOutcome(run.state.matches[0])});
  await act("rehearsal-courts",{sourceRevision:snapshot.revision,batch:{slots:moves},confirmed:true},409);
  const latest=await capture(),before=structuredClone(run.state);
  await act("rehearsal-courts",{sourceRevision:latest.revision,batch:{slots:moves},confirmed:true});
  assert.equal(run.revision,latest.revision+1);
  assert.deepEqual(run.state,{...before,matches:before.matches.map(m=>{
    const next=moves.find(move=>move.match===m.id);
    return next?{...m,time:next.time,court:next.court,courtId:"court-4"}:m;
  })});
  assert.equal(run.publishedRevision,null);
  assert.deepEqual((await passport(captain)).data.passport.sportingRecord,{records:[],seasons:[]});
  await act("lock-knockout",{confirmed:true,mode:"seeded"},422);
  for(const match of run.state.matches){
    const win=winsFor(match.a,match.b);
    await act("score",{match:match.id,outcome:{kind:"score",a:win?11:6,b:win?6:11}});
  }
  const seedingPoints=Object.fromEntries(run.state.pools.groups.map((group,i)=>[run.state.pairs[group.includes(champion)?champion:Math.min(...group)].id,100-i]));
  await act("lock-knockout",{confirmed:true,mode:"seeded"},422);
  await act("lock-knockout",{confirmed:true,mode:"seeded",seedingPoints});
  assert.deepEqual(run.state.pools.knockout.receipt.byeRecipients.map(x=>x.seed).sort(),[1,2]);
  await act("schedule",{stage:"knockout",start:"15:00",minutes:15,courts});
  for(const {id} of run.state.matches.filter(m=>m.stage==="knockout")){
    const match=run.state.matches.find(m=>m.id===id), win=winsFor(match.a,match.b);
    await act("score",{match:id,outcome:{kind:"score",a:win?11:7,b:win?7:11}});
  }
  await request(resultURL(),{status:404});
  assert.ok(!(await request("/passport/entries",{cookie:captain})).data.includes(resultURL()));
  await act("publish",{},422);
  await act("publish",{confirmed:true});
  const originalRevision=run.publishedRevision;
  const privatePoints=async()=> (await request("/api/event-studio/run?"+new URLSearchParams({event:event.id,division:division.id,view:"ranking-preview"}),{cookie:organiser})).data.preview;
  const initialPreview=await privatePoints();
  assert.equal(initialPreview.current.revision,originalRevision);
  assert.deepEqual(initialPreview.current.pairs.find(p=>p.pair===champion).players.map(p=>[p.points,p.state]),[[150,"counts"],[150,"counts"]]);
  const record=async cookie=>(await passport(cookie)).data.passport.sportingRecord;
  const firstA=await record(captain),firstB=await record(partner);
  assert.equal(firstA.records.length,1);
  assert.equal(firstB.records.length,1);
  assert.equal(firstA.records[0].partner,roles.partner);
  assert.equal(firstB.records[0].partner,roles.captain);
  assert.deepEqual(firstA.records[0].placement,{stage:"final",place:1});
  assert.equal(firstA.records[0].revision,originalRevision);
  assert.deepEqual(firstA.records[0].award,firstB.records[0].award);
  assert.equal(firstA.records[0].award.points,150);
  assert.equal(firstA.records[0].award.discipline,"mixed-doubles");
  assert.equal(firstA.seasons[0].points,150);
  assert.deepEqual(await record(spare),{records:[],seasons:[]});
  const final=run.state.matches.at(-1);
  const original=await request(resultURL());
  for(const cookie of [captain,partner]){
    assert.ok((await request("/passport/entries",{cookie})).data.includes(resultURL()));
    assert.ok((await request(entryURL(),{cookie})).data.includes(resultURL()));
  }
  assert.ok(!(await request("/passport/entries",{cookie:spare})).data.includes(resultURL()));
  assert.match(original.data,/Organiser-verified results/);
  function winner(markup){
    // The podium is now above the match history; never mistake an earlier pool
    // winner for the category champion.
    return markup.match(/<article class="wp-podium-position" data-place="1">.*?<\/article>/s)?.[0];
  }
  const firstWinner=winner(original.data);
  assert.ok(firstWinner,"The public final winner must be visible");
  for(const name of [roles.captain,roles.partner])assert.ok(firstWinner.includes(name),"Both winning players must appear in the champion podium");
  const flipped={kind:"score",a:final.outcome.b,b:final.outcome.a};
  await act("score",{match:final.id,outcome:flipped},422);
  await act("score",{match:final.id,outcome:flipped,reason:"Synthetic signed score slip"});
  assert.equal(run.corrections[0].reason,"Synthetic signed score slip");
  assert.equal(winner((await request(resultURL())).data),firstWinner);
  assert.deepEqual(await record(captain),firstA);
  assert.deepEqual(await record(partner),firstB);
  const previewCorrection=await privatePoints();
  assert.deepEqual(previewCorrection.current,initialPreview.current);
  assert.deepEqual(previewCorrection.draft.pairs.find(p=>p.pair===champion).players.map(p=>p.points),[105,105]);
  await act("publish",{confirmed:true});
  const corrected=await request(resultURL());
  const current=await record(captain),currentPartner=await record(partner);
  assert.equal(current.records.length,1);
  assert.deepEqual(current.records[0].placement,{stage:"final",place:2});
  assert.deepEqual(current.records[0].award,currentPartner.records[0].award);
  assert.equal(current.records[0].award.points,105);
  assert.equal(current.seasons[0].points,105);
  assert.equal(current.seasons[0].counted,1);
  assert.ok(current.records[0].revision>originalRevision);
  const {data:exported}=await request("/api/event-studio/run?"+new URLSearchParams({event:event.id,division:division.id,view:"export",file:"json"}),{cookie:organiser});
  assert.deepEqual(exported.publications.map(p=>p.provisional.awards[champion].points),[150,105]);
  assert.equal(exported.publications[1].replaces,originalRevision);
  const audit=editions();
  assert.equal(audit.length,2);
  assert.deepEqual(run.provisionalPublications.map(row=>row.edition.awards[champion].points),[105,150]);
  assert.deepEqual(audit.map(item=>item.provisional.awards[champion].points),[150,105]);
  assert.deepEqual(audit.map(item=>item.replaces),[null,originalRevision]);
  await act("publish",{confirmed:true});
  assert.deepEqual(editions(),audit);
  assert.doesNotMatch(JSON.stringify(current),/Synthetic signed score slip|solo\.wpu\.test/);
  const correctedWinner=winner(corrected.data);
  assert.ok(correctedWinner&&correctedWinner!==firstWinner,"Republishing changes the public champion podium");
  const replacement=run.state.pairs[final.a===champion?final.b:final.a].label;
  for(const name of replacement.split(/\s+\/\s+/))assert.ok(correctedWinner.includes(name),"The corrected final winner must be shown");
  for(const name of [roles.captain,roles.partner])assert.ok(!correctedWinner.includes(name),"The previous champion is no longer first");
  assert.doesNotMatch(corrected.data,/solo\.wpu\.test|Synthetic signed score slip|WPU-[A-F0-9]{32}/);
  console.log("Passed scoped Live access, check-in, court move, seeded knockout, verified publication, and audited correction with explicit republication, both Passport records, and provisional award revision without duplication.");
}

// Separate in-memory event with one shared Passport pair and two independent divisions.
export async function verifySharedCourts({assert,request,signIn,organiser,organisation,draft,division,roles,seededPairs,setup,closeShared}){
  const captain=(await signIn("captain",roles.captain,228)).cookie;
  const partner=(await signIn("partner",roles.partner,229)).cookie;
  const divisions=["Morning Doubles","Afternoon Doubles"].map(name=>({...division,id:crypto.randomUUID(),name,kind:"doubles",format:"round-robin",capacity:4}));
  const studio="/api/event-studio",path=studio+"/run";
  const send=(path,body,status)=>request(path,{cookie:organiser,body,status});
  let {data:{event}}=await send(studio,{action:"create",organisation,draft:{...draft,title:"Shared Court Test Cup",divisions}},201);
  ({data:{event}}=await send(studio,{action:"publish",id:event.id,revision:event.revision}));
  const {data:{book}}=await request(studio+"/schedule?event="+event.id,{cookie:organiser});
  book.plans[0].timing={minutes:15,rest:10};
  await send(studio+"/schedule",{event:event.id,revision:0,eventRevision:event.revision,book});
  async function register(div,pairs){
    const {data:{setup:config}}=await send(studio+"/entries",{event:event.id,division:div.id,action:"save-setup",setupRevision:0,eventRevision:event.revision,settings:setup});
    await send(studio+"/entries",{event:event.id,division:div.id,action:"open",setupRevision:config.revision});
    for(const [a,b] of pairs){
      const fields={event:event.slug,division:div.id};
      const {data:{entry:invitation}}=await request("/api/events/entries",{cookie:a,body:{action:"enter",...fields}});
      await request("/api/events/entries",{cookie:b,body:{action:"accept",invite:invitation.invite,...fields}});
    }
  }
  await register(divisions[0],[[captain,partner],...seededPairs.slice(0,3)]);
  await register(divisions[1],[[captain,partner],...seededPairs.slice(3,6)]);
  closeShared(event.id);
  const url=i=>path+"?"+new URLSearchParams({event:event.id,division:divisions[i].id});
  const get=async i=>(await request(url(i),{cookie:organiser})).data.run;
  const values=await Promise.all([get(0),get(1)]);
  const act=async (i,action,extra={},status=200)=>{
    const {data}=await send(path,{event:event.id,division:divisions[i].id,revision:values[i].revision,action,...extra},status);
    if(data.run)values[i]=data.run;
    return data;
  };
  for(const i of [0,1]){
    assert.equal(values[i].candidates.length,4);
    await act(i,"check-in",{ids:values[i].candidates.map(p=>p.id)});
    await act(i,"lock");
  }
  const schedule=(start,court)=>({start,courts:[court],minutes:15});
  await act(0,"schedule",schedule("09:00","Court 1"));
  assert.match((await act(1,"schedule",schedule("09:00","Court 1"),422)).error,/court is occupied by Morning Doubles/i);
  assert.match((await act(1,"schedule",schedule("09:00","Court 2"),422)).error,/player has another match or needs more rest in Morning Doubles/i);
  assert.equal((await get(1)).state.matches.every(m=>!m.time),true);
  await act(1,"schedule",schedule("12:00","Court 1"));
  const board=async()=> (await request(path+"?"+new URLSearchParams({event:event.id,view:"courts"}),{cookie:organiser})).data.slots;
  assert.equal((await board()).length,12);
  const cards=async cookie=>[...(await request("/passport/entries",{cookie})).data.matchAll(/<section class="es-player-match".*?<\/section>/gs)]
    .map(([card])=>card.replace(/<!--.*?-->/g,""));
  assert.deepEqual(await cards(captain),[],"Both unreleased divisions remain private");
  const {data:release}=await request(studio+"/schedule?view=publication&event="+event.id,{cookie:organiser});
  await send(studio+"/schedule",{event:event.id,action:"publish-fixtures",revision:release.revision,eventRevision:release.eventRevision,
    publishedRevision:release.publishedRevision,basis:release.basis,confirmed:true});
  const original=await cards(captain);
  assert.equal(original.length,2);
  assert.deepEqual(await cards(partner),original);
  const morning=values[0], afternoon=values[1];
  const sharedMatch=run=>run.state.matches.find(m=>[m.a,m.b].some(i=>run.state.pairs[i].label.includes(roles.captain)));
  const early=sharedMatch(morning), late=sharedMatch(afternoon);
  const shift=(court,time)=>({sourceRevision:afternoon.revision,batch:{slots:[{match:late.id,court,time}]}});
  const snap=(await request(url(1)+"&view=rehearsal",{cookie:organiser})).data.snapshot;
  assert.equal(snap.peers.length,1);
  assert.equal(snap.peers[0].name,divisions[0].name);
  await act(1,"rehearsal-courts",{...shift("Court 1",early.time),preview:true},422);
  const earlyEnd=early.time.split(":").map(Number).reduce((h,m)=>h*60+m)+15;
  const restSlot=String(Math.floor(earlyEnd/60)).padStart(2,"0")+":"+String(earlyEnd%60).padStart(2,"0");
  assert.match((await act(1,"rehearsal-courts",{...shift("Court 2",restSlot),preview:true},422)).error,/needs more rest/);
  await act(1,"rehearsal-courts",{...shift("Court 2","11:00"),preview:true});
  assert.deepEqual(await cards(captain),original);
  await act(1,"rehearsal-courts",{...shift("Court 2","11:00"),confirmed:true});
  const changed=await cards(captain);
  assert.equal(changed[0],original[0]);
  assert.match(changed[1],/11:00 · Court 2/);
  assert.ok((await board()).some(s=>s.id===divisions[1].id+":"+late.id&&s.court==="Court 2"&&s.time==="11:00"));
  assert.deepEqual(await cards(partner),changed);
  assert.deepEqual(await get(0),morning);
  console.log("Passed two divisions sharing one court, including court and shared-player collision rejection, mandatory rest, and a Live-confirmed move reflected in both Passports.");
}
