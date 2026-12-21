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
