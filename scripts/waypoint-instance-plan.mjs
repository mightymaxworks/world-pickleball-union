// Usage: node scripts/waypoint-instance-plan.mjs <manifest.json> <allocated-resources.json> <inventory.json>
// Output is a non-deployable review plan; no network, provider calls, or config writes.
import {readFile} from "node:fs/promises";
import {planInstanceDeployment} from "../src/lib/waypoint/instance-deployment.ts";
const paths=process.argv.slice(2);
if(paths.length!==3)throw Error("Supply manifest, allocated resource metadata and reviewed inventory JSON files");
const read=async p=>JSON.parse(await readFile(p,"utf8"));
const [manifest,resources,inventory,wpu]=await Promise.all([...paths,new URL("../wrangler.jsonc",import.meta.url)].map(read));
const keys=["workerNames","databaseIds","databaseNames","cacheNames","rateNamespaceIds","origins"];
if(!inventory||Object.keys(inventory).some(k=>!keys.includes(k))||!keys.every(k=>Array.isArray(inventory[k])&&inventory[k].every(v=>typeof v==="string")))throw Error("Complete nonsecret resource inventory required");
const used={
 workerNames:[wpu.name,...inventory.workerNames],
 databaseIds:[...wpu.d1_databases.map(d=>d.database_id),...inventory.databaseIds],
 databaseNames:[...wpu.d1_databases.map(d=>d.database_name),...inventory.databaseNames],
 cacheNames:[...wpu.r2_buckets.map(b=>b.bucket_name),...inventory.cacheNames],
 rateNamespaceIds:[...wpu.ratelimits.map(r=>r.namespace_id),...inventory.rateNamespaceIds],
 origins:inventory.origins,
};
console.log(JSON.stringify(planInstanceDeployment(manifest,resources,used),null,2));
