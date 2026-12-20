// Exact-build, loopback-only acceptance. Each invocation of the solo harness
// creates a fresh fictional database and session authority. Never use this for
// a hosted origin, real organiser, or a production database.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const shapes={
  "community-16":{argument:"--verify-public-rollout",env:{WPU_QA_COMMUNITY_EVENTS:"1"}},
  "sporting-16":{argument:"--verify-public-rollout",env:{WPU_QA_ORGANISER_APPLICATIONS:"1",WPU_QA_SPORTING_16:"1"}},
  "players-96":{argument:"--verify-external",env:{WPU_QA_EVENT_SCALE:"96"}},
  "players-300":{argument:"--verify-external",env:{WPU_QA_EVENT_SCALE:"300"}},
  "teams-32-elimination":{argument:"--verify-tournament-day",env:{WPU_QA_TEAM_SCALE:"1",WPU_QA_TEAM_SCALE_FORMAT:"elimination"}},
  "teams-32-pools":{argument:"--verify-tournament-day",env:{WPU_QA_TEAM_SCALE:"1",WPU_QA_TEAM_SCALE_FORMAT:"pools"}},
};
const requested=process.argv.slice(2);
assert.ok(requested.every(id=>Object.hasOwn(shapes,id)),"Unknown fixture shape. Choose "+Object.keys(shapes).join(", "));
const selected=requested.length?[...new Set(requested)]:Object.keys(shapes);
const basePort=Number(process.env.WAYPOINT_SCALE_PROOF_PORT??3240);
assert.ok(Number.isInteger(basePort)&&basePort>=1024&&basePort<=65535-2*selected.length);
const build=(await readFile(new URL("../.next/BUILD_ID",import.meta.url),"utf8")).trim();
assert.ok(build,"Build the exact candidate before running these fixtures.");
const inherited=Object.fromEntries(Object.entries(process.env).filter(([key])=>
  !/^(AUTH_|WPU_|WAYPOINT_|CLOUDFLARE_|CF_|RESEND_|STRIPE_|OPENAI_|AWS_|SUPABASE_|DATABASE_URL)/.test(key)||key==="WPU_SOLO_CHROMIUM"));
const solo=fileURLToPath(new URL("./wpu-solo-tournament.mjs",import.meta.url));
let index=0;
for(const [instance,brand] of [["WPU",""],["Partner","Waypoint Partner Sandbox"]]){
  for(const id of selected){
    const shape=shapes[id];
    const port=basePort+index++;
    console.log(JSON.stringify({phase:"starting",build,instance,fixture:id,port}));
    const result=spawnSync(process.execPath,[solo,shape.argument],{stdio:"inherit",env:{
      ...inherited,...shape.env,NEXT_TELEMETRY_DISABLED:"1",WAYPOINT_INSTANCE_NAME:brand,
      WPU_SOLO_PORT:String(port),WPU_QA_NATIVE_D1:"1",
    }});
    if(result.error)throw result.error;
    assert.equal(result.status,0,`${instance} ${id} did not pass (${result.signal??result.status}).`);
    console.log(JSON.stringify({phase:"passed",build,instance,fixture:id,port}));
  }
}
console.log(`Exact build ${build}: ${index} isolated fixture cases across WPU and Partner passed.`);
