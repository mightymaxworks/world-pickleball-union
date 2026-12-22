import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { chromium } from "playwright";

const buildId = (await readFile(new URL("../.next/BUILD_ID", import.meta.url), "utf8")).trim();
const basePort = Number(process.env.WAYPOINT_PROOF_PORT ?? 3210);
assert.ok(Number.isInteger(basePort) && basePort >= 1024 && basePort < 65535);
const inherited = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !/^(AUTH_|WPU_|WAYPOINT_|CLOUDFLARE_|CF_|RESEND_)/.test(key) || key === "WPU_SOLO_CHROMIUM"));

function start(port, brand) {
  const origin = "http://localhost:" + port;
  const child = fork(new URL("./wpu-solo-tournament.mjs", import.meta.url), ["--verify-public-rollout"], {
    env: {
      ...inherited,
      NEXT_TELEMETRY_DISABLED: "1",
      WAYPOINT_QA_INSTANCE_PROOF: "1",
      WAYPOINT_INSTANCE_NAME: "",
      WAYPOINT_INSTANCE_MANIFEST: brand?JSON.stringify({version:1,instanceId:"fictional-partner",displayName:brand,publicOrigin:"https://partner.invalid",defaultLocale:"en",timezone:"Asia/Shanghai",theme:{primary:"#7C2237",accent:"#FFDD99",link:"#A0364D"}}):"",
      WPU_SOLO_PORT: String(port),
      WPU_QA_NATIVE_D1: "1",
      WPU_QA_ORGANISER_APPLICATIONS: "1",
      WPU_QA_ORGANISER_SIGNIN_BROWSER: "1",
    },
  });
  const exit = once(child, "exit");
  const fixture = Promise.race([
    once(child, "message").then(([message]) => message),
    exit.then(([code, signal]) => { throw new Error(origin + " exited before acceptance (" + (signal ?? code) + ")"); }),
  ]);
  return {origin, child, exit, fixture};
}

async function verify(origin, path, status, cookie) {
  const result = await fetch(origin + path, {
    headers: cookie ? {Cookie: cookie} : {},
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(result.status, status, origin + path);
  return result.text();
}

const instances = [start(basePort), start(basePort + 1, "Waypoint Partner Sandbox")];
try {
  console.log("Shared Next production build", buildId);
  const [wpu, partner] = await Promise.all(instances.map(async instance => ({
    origin: instance.origin,
    ...await instance.fixture,
  })));
  assert.ok(wpu.eventId !== partner.eventId, "Instances must create different fixture records");
  const studioApi = "/api/event-studio";
  const studioPage = "/event-studio?workspace=mine";
  for (const [home, remote, brand] of [
    [wpu, partner, /aria-label="World Pickleball Union home"/],
    [partner, wpu, /aria-label="Waypoint Partner Sandbox home"/],
  ]) {
    const dashboard = JSON.parse(await verify(home.origin, studioApi, 200, home.cookie));
    assert.ok(dashboard.events.some(event => event.id === home.eventId));
    assert.ok(dashboard.events.every(event => event.id !== remote.eventId));
    const studio=await verify(home.origin, studioPage, 200, home.cookie);
    assert.match(studio, brand);
    if(home===partner){assert.match(studio,/data-waypoint-instance="fictional-partner"/);assert.match(studio,/#7C2237/i);assert.match(studio,/Language preference/);}
    await verify(home.origin, studioApi, 401, remote.cookie);
    await verify(home.origin, "/events/" + home.eventSlug, 200);
    await verify(home.origin, "/events/" + remote.eventSlug, 404);
    console.log(home.origin, "own event and configured brand visible, foreign session and event rejected");
    {
      const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
      try{
        const context=await browser.newContext({viewport:home===partner?{width:390,height:850}:{width:1440,height:960}});
        const split=home.cookie.indexOf("=");
        await context.addCookies([{url:"https://localhost",name:home.cookie.slice(0,split),value:home.cookie.slice(split+1),secure:true,httpOnly:true}]);
        const page=await context.newPage();
        const writes=[];
        page.on("request",r=>{if(!["GET","HEAD"].includes(r.method())&&new URL(r.url()).pathname.startsWith("/api/event-studio"))writes.push(r.method()+" "+r.url());});
        const openEvent=id=>page.goto(home.origin+"/event-studio?event="+encodeURIComponent(id)+"&step=prepare&view=home");
        await openEvent(home.eventId);
        await page.getByRole("region",{name:"Tournament guide",exact:true}).waitFor();
        await page.getByLabel("Language preference (preview)",{exact:true}).selectOption("zh-Hans");
        await page.getByRole("button",{name:"所有赛事",exact:true}).waitFor();
        if(home===partner)assert.equal(await page.getByLabel("视图",{exact:true}).isVisible(),true);
        await page.getByRole("heading",{name:"做好赛事准备",exact:true,level:1}).waitFor();
        const guide=page.getByRole("region",{name:"赛事指南",exact:true});
        await guide.waitFor();
        await guide.getByText("查看完整流程",{exact:true}).click();
        await guide.getByText("完成赛事签核并下载凭证",{exact:true}).waitFor();
        const privateDraft=dashboard.events.find(e=>e.publishedRevision===null&&e.draft?.divisions?.length&&!e.draft.community);
        assert.ok(privateDraft,"An isolated private tournament draft is required");
        await openEvent(privateDraft.id);
        await page.getByRole("heading",{name:"私下准备赛事",exact:true}).waitFor();
        await page.getByRole("list",{name:"准备步骤",exact:true}).waitFor();
        await page.getByText("发布前审核公开赛事页面。开放报名与正式开赛仍是两项独立操作。",{exact:true}).waitFor();
        await openEvent(home.eventId);
        await page.getByRole("region",{name:"赛事指南",exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
        await page.reload();
        await page.getByRole("button",{name:"所有赛事",exact:true}).waitFor();
        assert.deepEqual(writes,[],"Locale and organiser guide navigation must not write event state");
        const afterGuide=JSON.parse(await verify(home.origin,studioApi,200,home.cookie));
        assert.deepEqual(afterGuide.events,dashboard.events,"Locale and guide must leave event records unchanged");
        if(home===partner){
        await page.getByText("赛事选项",{exact:true}).click();
        await page.getByRole("button",{name:"打开私下演练",exact:true}).click();
        await page.locator('.es-connected[data-mode="rehearse"]').waitFor();
        await page.locator(".es-connected-state").filter({hasText:"仅演练"}).waitFor({state:"attached"});
        await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
        await page.locator(".es-connected-state").filter({hasText:"Practice only"}).waitFor({state:"attached"});
        }else{
          await page.getByLabel("语言偏好（预览）",{exact:true}).selectOption("en");
          await page.getByRole("region",{name:"Tournament guide",exact:true}).waitFor();
        }
        await page.getByRole("button",{name:"All events",exact:true}).waitFor();

        await context.close();
      }finally{await browser.close();}
    }
  }
} finally {
  for (const {child} of instances) {
    if (child.connected) child.disconnect();
    if (child.exitCode === null && child.signalCode === null) {
      const timer = setTimeout(() => child.kill("SIGKILL"), 10000);
      timer.unref();
    }
  }
}
for (const {exit} of instances) {
  const [status] = await exit;
  assert.equal(status, 0, "An instance failed to cleanly close");
}
console.log("Two-instance Waypoint acceptance passed.");

