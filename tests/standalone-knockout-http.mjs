import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { emptyDraft } from "../src/lib/events/model.ts";
import { newDivision } from "../src/lib/events/competition.ts";

export async function verifyStandaloneKnockout({request,signIn,organiser,organisation,query,reopen}){
  const gates=globalThis[Symbol.for("__cloudflare-context__")].env;
  for(const [kind,category,count] of [["singles","singles",5],["doubles","doubles",3]]){
    const d={...newDivision(category,randomUUID(),[]),name:kind==="singles"?"Singles Knockout":"Doubles Knockout",format:"single-elimination",capacity:count};
    const date=new Date(Date.now()+18*86400000).toISOString().slice(0,10);
    const studio="/api/event-studio";
    const {data:{event:created}}=await request(studio,{cookie:organiser,status:201,body:{action:"create",organisation,draft:{...emptyDraft(),title:d.name,date,timezone:"UTC",venue:"Pilot Courts",divisions:[d]}}});
    const {data:{event}}=await request(studio,{cookie:organiser,body:{action:"publish",id:created.id,revision:created.revision}});
    const base={event:event.id,division:d.id};
    const setup={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:"organiser@solo.wpu.test",terms:"Synthetic test entries."};
    const {data}=await request(studio+"/entries",{cookie:organiser,body:{...base,action:"save-setup",setupRevision:0,eventRevision:event.revision,settings:setup}});
    await request(studio+"/entries",{cookie:organiser,body:{...base,action:"open",setupRevision:data.setup.revision}});
    const entry=(cookie,action,extra={})=>request("/api/events/entries",{cookie,body:{...extra,event:event.slug,division:d.id,action}});
    const ids=[];
    for(let i=0;i<count;i++){
      const login=async side=>{
        const {cookie}=await signIn("ko-"+kind+"-"+i+"-"+side.toLowerCase(),"Knockout "+kind+" "+i+" "+side,120+i*2+Number(side==="B"));
        await entry(cookie,"birthDate",{birthDate:"1980-01-01"});
        return cookie;
      };
      const {data:{entry:row}}=await entry(await login("A"),"enter");
      ids.push(row.id);
      if(kind==="doubles")assert.equal((await entry(await login("B"),"accept",{invite:row.invite})).data.entry.status,"confirmed");
      else assert.equal(row.status,"confirmed");
    }
    const path=studio+"/run",params={...base,entrantKind:kind,format:"single-elimination"};
    const url=path+"?"+new URLSearchParams(params);
    await request(path+"?"+new URLSearchParams(base),{cookie:organiser,status:404});
    gates.WPU_STANDALONE_KNOCKOUT_ENABLED="false";
    await request(url,{cookie:organiser,status:404});
    gates.WPU_STANDALONE_KNOCKOUT_ENABLED="true";
    let {data:{run}}=await request(url,{cookie:organiser});
    async function act(action,extra={},status=200){
      const {data}=await request(path,{cookie:organiser,status,body:{...params,revision:run.revision,action,...extra}});
      if(data.run)run=data.run;
      return data;
    }
    await act("check-in",{ids});
    await query("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=? AND division_id=?",event.id,d.id);
    await act("lock",{seedOrder:ids},422);
    await act("lock",{seedOrder:ids.map(()=>ids[0]),confirmed:true},422);
    await act("lock",{seedOrder:ids,confirmed:true});
    assert.deepEqual(run.state.standaloneKnockout.receipt.byeRecipients.map(x=>x.seed).sort(),count===5?[1,2,3]:[1]);
    assert.equal(run.state.matches.length,count-1);
    await act("schedule",{start:"09:00",minutes:20,courts:["Court 1","Court 2"]});
    const score=(winner="a")=>({kind:"score",a:winner==="a"?11:8,b:winner==="a"?8:11});
    const finalId=run.state.matches.at(-1).id;
    await act("score",{match:finalId,outcome:score()},422);
    const opening=run.state.matches[0].id;
    await act("score",{match:opening,outcome:{kind:"walkover",winner:"a"}});
    for(const {id} of run.state.matches.slice(1)){
      await act("start-match",{match:id});
      await act("score",{match:id,outcome:score()});
    }
    await act("score",{match:opening,outcome:score("b"),reason:"Review after later round"},409);
    const publicUrl="/events/"+event.slug+"/results/"+d.id;
    await request(publicUrl,{status:404});
    await act("publish",{confirmed:true});
    const read=async()=>JSON.parse((await query("SELECT public_json FROM wpu_tournament_runs WHERE event_id=? AND division_id=?",event.id,d.id))[0].public_json);
    const previous=await read();
    assert.equal(previous.standings.length,0);
    assert.equal(previous.matches.length,count-1);
    assert.equal(previous.pools,undefined);
    assert.equal(previous.matches[0].outcome.kind,"walkover");
    const markup=(await request(publicUrl)).data;
    assert.match(markup,/Knockout ladder/);
    assert.match(markup,/Single elimination/);
    await act("score",{match:finalId,outcome:score("b")},422);
    await act("score",{match:finalId,outcome:score("b"),reason:"Checked final scorecard"});
    assert.deepEqual(await read(),previous);
    await reopen();
    ({data:{run}}=await request(url,{cookie:organiser}));
    assert.equal(run.corrections[0].reason,"Checked final scorecard");
    await act("publish",{confirmed:true});
    assert.equal((await read()).final.winner,previous.final.runnerUp);
  }
  gates.WPU_STANDALONE_KNOCKOUT_ENABLED="false";
  console.log("Standalone singles and doubles knockout passed seeding, byes, walkovers, scoring, correction and republication.");
}
