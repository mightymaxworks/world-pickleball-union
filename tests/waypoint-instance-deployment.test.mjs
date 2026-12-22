import {test} from "node:test";
import assert from "node:assert/strict";
import {WPU_INSTANCE} from "../src/lib/waypoint/instance-manifest.ts";
import {planInstanceDeployment} from "../src/lib/waypoint/instance-deployment.ts";
const manifest={...WPU_INSTANCE,instanceId:"fictional-arena",displayName:"Fictional Arena",publicOrigin:"https://arena.invalid",defaultLocale:"zh-Hans"};
delete manifest.logoPath;
const resources={databaseId:"b6666666-1111-4222-8333-abcdefabcdef",rateNamespaceId:"12345678"};
const used={workerNames:["world-pickleball-union"],databaseIds:["a6666666-1111-4222-8333-abcdefabcdef"],databaseNames:["wpu-supporters"],cacheNames:["world-pickleball-union-opennext-cache"],rateNamespaceIds:["87654321"],origins:["https://other.invalid"]};
test("same build, separate deterministic binding names; no real routes or inherited vars",()=>{
 const plan=planInstanceDeployment(manifest,resources,used);
 assert.equal(plan.releaseEligible,false);
 assert.equal(plan.config.name,"wp-fictional-arena");
 assert.equal(plan.config.services[0].service,plan.config.name);
 assert.equal(plan.config.d1_databases[0].database_id,resources.databaseId);
 assert.equal(plan.config.r2_buckets[0].bucket_name,"wp-fictional-arena-cache");
 assert.deepEqual(Object.keys(plan.config.vars),["WAYPOINT_INSTANCE_MANIFEST"]);
 assert.equal(plan.config.keep_vars,false);assert.equal(plan.config.workers_dev,false);assert.equal(plan.config.preview_urls,false);
 assert.equal("routes" in plan.config,false);
 assert.equal(JSON.stringify(plan).includes("wpu-supporters"),false);
 assert.deepEqual(plan,planInstanceDeployment(manifest,resources,used));
});
test("refuses production, reused or malformed resource metadata and origin collisions",()=>{
 for(const bad of [{...manifest,instanceId:"world-pickleball-union"},{...manifest,instanceId:"wpu-fake"},{...manifest,publicOrigin:WPU_INSTANCE.publicOrigin},{...manifest,publicOrigin:"https://events.worldpickleball.world"},{...manifest,publicOrigin:"https://other.invalid"},{...manifest,publicOrigin:"https://sub.other.invalid"}])assert.throws(()=>planInstanceDeployment(bad,resources,used));
 for(const bad of [{...resources,databaseId:used.databaseIds[0]},{...resources,rateNamespaceId:used.rateNamespaceIds[0]},{...resources,token:"secret"},{...resources,databaseId:"not-id"},{...resources,rateNamespaceId:"001"}])assert.throws(()=>planInstanceDeployment(manifest,bad,used));
 for(const more of [{workerNames:["wp-fictional-arena"]},{databaseNames:["wp-fictional-arena-db"]},{cacheNames:["wp-fictional-arena-cache"]}])assert.throws(()=>planInstanceDeployment(manifest,resources,{...used,...more}));
});


test("Mandarin guide covers preparation, rehearsal and live decisions without changing destinations",async()=>{
 const {workspaceGuide}=await import("../src/lib/events/workspace-guide.ts");
 const {workspaceModes,workspaceViews}=await import("../src/lib/events/workspace.ts");
 const baseLive={checked:2,pairs:4,pools:1,scheduled:0,matches:3,scored:0,qualifiers:0,published:false,correction:false};
 const states=[undefined,baseLive,{...baseLive,matches:0},{...baseLive,scheduled:2},{...baseLive,scheduled:3},{...baseLive,correction:true},{...baseLive,awaitingKnockout:true},{...baseLive,scored:3,published:true}];
 const practices=[undefined,{entries:4,groups:1,issues:0,scored:0},{entries:4,groups:1,issues:1,blockers:1,scored:0},{entries:4,groups:1,issues:0,scored:1}];
 const han=/\p{Script=Han}/u;
 for(const {id:mode} of workspaceModes)for(const {id:view} of workspaceViews)for(const published of [false,true])for(const hasDivisions of [false,true])for(const practiceReady of [false,true])for(const live of states)for(const practice of practices){
  const input={mode,view,published,hasDivisions,practiceReady,live,practice};
  const en=workspaceGuide(input),zh=workspaceGuide(input,"zh-Hans");
  assert.deepEqual(workspaceGuide(input,"en"),en);
  assert.deepEqual(zh.to,en.to);assert.equal(Boolean(zh.action),Boolean(en.action));
  assert.match(zh.title,han);assert.match(zh.detail,han);if(zh.action)assert.match(zh.action,han);
 }
 const input={mode:"live",view:"home",published:true,hasDivisions:true,practiceReady:false,live:baseLive};
 assert.match(workspaceGuide(input,"zh-Hans").detail,/3 场比赛/);
 assert.match(workspaceGuide({...input,live:{...baseLive,scheduled:2}},"zh-Hans").detail,/1 场比赛/);
 assert.equal(workspaceGuide(input).detail,"3 matches need courts and start times.");
});

test("localised organiser status is presentation only",async()=>{
 const {studioStatusText,studioMessages}=await import("../src/lib/waypoint/studio-messages.ts");
 assert.deepEqual(Object.keys(studioMessages("zh-Hans")),Object.keys(studioMessages("en")));
 for(const value of ["Draft saved","Draft not saved","Draft needs attention","Page published","Page published · draft changes","Online registration open","Court scoring locked","Checking scoring status…"]){
  assert.equal(studioStatusText("en",value),value);assert.match(studioStatusText("zh-Hans",value),/\p{Script=Han}/u);
 }
 assert.equal(studioStatusText("zh-Hans","Fictional event name"),"Fictional event name");
 assert.equal(studioStatusText("zh-Hans","constructor"),"constructor");
});
