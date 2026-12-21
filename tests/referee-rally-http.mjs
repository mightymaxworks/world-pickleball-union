import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {chromium} from "playwright";

export async function verifyRallyPilot({request,event,doubles,match,officialCookie,outsider,live,runs,organiser,base,query}){
  const url="/api/event-studio/official";
  const scope={event:event.id,division:doubles.id,match:match.id};
  globalThis[Symbol.for("__cloudflare-context__")].env.WPU_REFEREE_RALLY_EVENT_ID=event.id;
  const get=async()=>(await request(url,{cookie:officialCookie})).data.fixtures[0];
  const send=async(action,extra={},status=200,cookie=officialCookie)=>{
    const m=await get();
    return (await request(url,{cookie,status,body:{...scope,action,revision:m.revision,boardRevision:m.rally?.revision,...extra}})).data;
  };
  await send("start-match");
  const a=randomUUID(),b=randomUUID(),receipt=randomUUID();
  await send("rally-claim",{device:a});
  await send("rally-claim",{device:b},409);
  await send("rally-edit",{device:a,receipt,rally:{type:"game",serve:"a",a:0,b:1}});
  const win={type:"rally",winner:"a"};
  const render=async()=>(await request("/events/"+event.slug)).data;
  // Assigned officials may score privately, but spectators must not see the
  // match until the organiser explicitly releases confirmed fixtures.
  assert.doesNotMatch(await render(),/Live score[^<]*0–0/);
  const schedule="/api/event-studio/schedule";
  const {data:release}=await request(schedule+"?view=publication&event="+event.id,{cookie:organiser});
  assert.equal(release.stage,"private");
  await request(schedule,{cookie:organiser,body:{event:event.id,action:"publish-fixtures",revision:release.revision,
    eventRevision:release.eventRevision,publishedRevision:release.publishedRevision,basis:release.basis,confirmed:true}});
  assert.match(await render(),/Live score[^<]*0–0/);
  const auditReceipt=randomUUID();
  const previous=(await get()).rally.revision;
  await send("rally-edit",{device:a,receipt:auditReceipt,rally:win});
  await send("rally-edit",{device:a,boardRevision:previous,receipt:auditReceipt,rally:win});
  assert.deepEqual((await get()).rally.board.score,[1,0]);
  await send("rally-edit",{device:a,receipt:auditReceipt,rally:{type:"rally",winner:"b"}},409);
  await send("rally-edit",{device:a,receipt:randomUUID(),rally:win},404,outsider);
  await send("rally-edit",{device:a,receipt:randomUUID(),rally:{type:"undo"}});
  assert.deepEqual((await get()).rally.board.score,[0,0]);
  const load=async()=>{
    const {data:{run}}=await request("/api/event-studio/run?"+new URLSearchParams({event:event.id,division:doubles.id,entrantKind:"doubles"}),{cookie:organiser});
    runs.set(doubles.id,run);
    return run;
  };
  await load();
  await live(doubles,"rally-release",{match:match.id});
  await send("rally-edit",{device:a,receipt:randomUUID(),rally:win},409);

  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    const i=officialCookie.indexOf("=");
    await page.context().addCookies([{url:"https://localhost",name:officialCookie.slice(0,i),value:officialCookie.slice(i+1),secure:true,httpOnly:true}]);
    page.setDefaultTimeout(14000);
    await page.goto(base+"/event-studio/official");
    await page.getByRole("region",{name:"Assigned matches",exact:true}).getByRole("button",{name:/^Manage .* — (Open match|Report score)$/}).click();
    await page.getByRole("button",{name:"Use this device to score",exact:true}).click();
    await page.getByRole("button",{name:/won rally/}).first().waitFor();
    let posted=0;
    await page.route("**/api/event-studio/official",async route=>{
      if(route.request().method()!=="POST"||route.request().postDataJSON()?.action!=="rally-edit")return route.continue();
      if(++posted!==1)return route.continue();
      const committed=await route.fetch();
      assert.equal(committed.status(),200);
      return route.abort();
    });
    await page.getByRole("button",{name:/won rally/}).first().click();
    await page.getByText(/Not confirmed. Reconnect/).waitFor();
    await page.reload();
    await page.getByRole("region",{name:"Assigned matches",exact:true}).getByRole("button",{name:/^Manage .* — (Open match|Report score)$/}).click();
    await page.getByRole("button",{name:"Retry saved rally action",exact:true}).click();
    await page.getByLabel("Confirmed score",{exact:true}).getByText("1 – 0",{exact:true}).waitFor();
    const [{n}]=await query(`SELECT count(*) n FROM wpu_tournament_run_audit WHERE event_id=? AND division_id=?
      AND json_extract(detail_json,'$.kind')='rally-edit' AND json_extract(detail_json,'$.rally.type')='rally'`,event.id,doubles.id);
    assert.equal(n,2,"One old rally and one replayed mobile rally, not three.");
    assert.equal((await get()).rally.board.score[0],1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  }finally{await browser.close();}
  // Release and resume on another device. The confirmed score survives both handovers.
  await load();
  await live(doubles,"rally-release",{match:match.id});
  await send("rally-claim",{device:b});
  assert.deepEqual((await get()).rally.board.score,[1,0]);
  for(let n=0;n<10;n++)await send("rally-edit",{device:b,receipt:randomUUID(),rally:win});
  const report=randomUUID();
  await send("rally-submit",{device:b,receipt:report});
  await send("rally-submit",{device:b,receipt:report});
  const recorded=await load();
  assert.equal(recorded.state.matches.find(m=>m.id===match.id).outcome,undefined);
  await live(doubles,"score",{match:match.id,officialReceipt:report});
  assert.deepEqual((await get()).outcome,{kind:"score",a:11,b:0});
  console.log("Point scoring pilot: role scope, doubles server state, undo, dropped response, device release and desk verification passed.");
}
