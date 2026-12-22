import {parseWaypointInstanceManifest,WPU_INSTANCE} from "./instance-manifest.ts";

// Nonsecret, pre-allocated infrastructure metadata. This generator never invokes
// Wrangler or the provider. It does not grant access or provision resources.
type Resources={databaseId:string;rateNamespaceId:string};
type UsedResources={workerNames:readonly string[];databaseIds:readonly string[];databaseNames:readonly string[];cacheNames:readonly string[];rateNamespaceIds:readonly string[];origins:readonly string[]};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=="00000000-0000-0000-0000-000000000000";
const namespace=(v:unknown):v is string=>typeof v==="string"&&/^[1-9][0-9]{0,9}$/.test(v);
function parseResources(value:unknown):Resources|undefined{
 if(!object(value)||Object.keys(value).some(k=>!["databaseId","rateNamespaceId"].includes(k))||!uuid(value.databaseId)||!namespace(value.rateNamespaceId))return;
 return {databaseId:value.databaseId.toLowerCase(),rateNamespaceId:value.rateNamespaceId};
}
function overlapsOrigin(origin:string,used:readonly string[]){
 const host=new URL(origin).hostname.toLowerCase();
 return used.some(value=>{const other=new URL(value).hostname.toLowerCase();return host===other||host.endsWith("."+other)||other.endsWith("."+host);});
}
export function planInstanceDeployment(manifestInput:unknown,resourcesInput:unknown,used:UsedResources){
 const manifest=parseWaypointInstanceManifest(manifestInput),resources=parseResources(resourcesInput);
 if(!manifest||!resources)throw Error("Invalid nonsecret instance or allocated resource metadata");
 if(manifest.instanceId===WPU_INSTANCE.instanceId||manifest.instanceId.startsWith("wpu-")||manifest.instanceId.length>40||overlapsOrigin(manifest.publicOrigin,[WPU_INSTANCE.publicOrigin,...used.origins]))throw Error("Reserved or overlapping instance identity");
 const name="wp-"+manifest.instanceId,databaseName=name+"-db",cacheName=name+"-cache";
 if(used.workerNames.includes(name)||used.databaseIds.some(id=>id.toLowerCase()===resources.databaseId)||used.databaseNames.includes(databaseName)||used.cacheNames.includes(cacheName)||used.rateNamespaceIds.includes(resources.rateNamespaceId))throw Error("Instance resources overlap; allocate independent resources");
 return {
   version:1 as const,instanceId:manifest.instanceId,releaseEligible:false as const,
   config:{
     "$schema":"node_modules/wrangler/config-schema.json",
     name,main:".open-next/worker.js",compatibility_date:"2026-11-18",
     compatibility_flags:["nodejs_compat","global_fetch_strictly_public"],
     // No inherited vars, routes, preview URLs or implicit production exposure.
     keep_vars:false,workers_dev:false,preview_urls:false,
     vars:{WAYPOINT_INSTANCE_MANIFEST:JSON.stringify(manifest)},
     assets:{directory:".open-next/assets",binding:"ASSETS"},
     images:{binding:"IMAGES"},
     r2_buckets:[{binding:"NEXT_INC_CACHE_R2_BUCKET",bucket_name:cacheName}],
     services:[{binding:"WORKER_SELF_REFERENCE",service:name}],
     ai:{binding:"WPU_REHEARSAL_AI"},
     ratelimits:[{name:"WPU_REHEARSAL_RATE",namespace_id:resources.rateNamespaceId,simple:{limit:6,period:60}}],
     d1_databases:[{binding:"WPU_DB",database_name:databaseName,database_id:resources.databaseId}],
   },
   pending:["Verify resource ownership and provider bindings","Install independently generated authentication and mail secrets",
     "Apply reviewed migrations to an empty isolated database and verify schema","Validate same-build role and language parity",
     "Verify domain ownership and enable routes only after release review","Review MCP registration and scoped read-only credentials","Record deployed build and rollback evidence"],
 };
}
