// Create an internal, complete source handover from an exact Git revision.
// This does not provision anything, deploy anything, or copy a database.
// Production binding config is replaced and automatic workflows quarantined.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,statSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join,dirname,relative} from "node:path";
import {pathToFileURL} from "node:url";
export const requiredSourcePaths=[
 "package.json","package-lock.json","src/app/event-studio","src/app/api/event-studio","src/app/api/event-studio/official","src/app/officiating","src/app/events",
 "src/app/passport","src/lib/events","src/lib/team-events","src/lib/tournaments","src/lib/waypoint",
 "src/app/events/[slug]/display","src/lib/public-events/display-feed.ts","database","public","scripts","tests","docs","AGENTS.md"
];
const sha=(bytes)=>createHash("sha256").update(bytes).digest("hex");
const forbiddenPath=name=>name.split("/").some(part=>part===".git"||part==="node_modules"||part===".next"||part===".open-next"||part===".wrangler"||part===".dev.vars"||/^\.env(?:\.|$)/.test(part)&&!/(?:example|sample|template)$/.test(part)||/\.(?:sqlite3?|db|pem|p12|pfx|key)$/i.test(part));
function manifestFiles(root,dir=root){
 return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry=>{
  const path=join(dir,entry.name),key=relative(root,path).split("\\").join("/");
  if(forbiddenPath(key)||entry.isSymbolicLink())throw Error("Prohibited package path: "+key);
  return entry.isDirectory()?manifestFiles(root,path):entry.isFile()?[{path:key,bytes:statSync(path).size,sha256:sha(readFileSync(path))}]:(()=>{throw Error("Unexpected file kind: "+key);})();
 });
}
export function neutralWrangler(){
 return {
  "$schema":"node_modules/wrangler/config-schema.json",
  name:"wp-standalone-local",main:".open-next/worker.js",compatibility_date:"2026-11-18",
  compatibility_flags:["nodejs_compat","global_fetch_strictly_public"],
  keep_vars:false,workers_dev:false,preview_urls:false,
  vars:{WAYPOINT_INSTANCE_MANIFEST:JSON.stringify({version:1,instanceId:"standalone-local",displayName:"Waypoint Tournament Sandbox",publicOrigin:"https://standalone.invalid",defaultLocale:"en",timezone:"Asia/Shanghai",theme:{primary:"#0B2A66",accent:"#C6FF3D",link:"#2B6FFF"}})},
  assets:{directory:".open-next/assets",binding:"ASSETS"},images:{binding:"IMAGES"},
  r2_buckets:[{binding:"NEXT_INC_CACHE_R2_BUCKET",bucket_name:"wp-standalone-local-cache"}],
  services:[{binding:"WORKER_SELF_REFERENCE",service:"wp-standalone-local"}],
  ai:{binding:"WPU_REHEARSAL_AI"},
  ratelimits:[{name:"WPU_REHEARSAL_RATE",namespace_id:"1",simple:{limit:6,period:60}}],
  d1_databases:[{binding:"WPU_DB",database_name:"wp-standalone-local-db",database_id:"00000000-0000-0000-0000-000000000000"}]
 };
}
export function packageRevision({repo=process.cwd(),ref,out}){
 if(typeof ref!=="string"||!/^[0-9a-f]{40}$/i.test(ref))throw Error("Use an exact 40-character Git commit SHA.");
 const output=resolve(out);
 if(existsSync(output)||!output.endsWith(".tar.gz"))throw Error("Choose a new .tar.gz output path.");
 const resolved=execFileSync("git",["rev-parse","--verify",ref+"^{commit}"],{cwd:repo,encoding:"utf8"}).trim();
 if(resolved!==ref.toLowerCase())throw Error("Revision did not match.");
 // Reject tracked secrets, local databases and symlink entries before extraction.
 const entries=execFileSync("git",["ls-tree","-r","-z",ref],{cwd:repo,encoding:"utf8",maxBuffer:32*1024*1024}).split("\0").filter(Boolean);
 for(const line of entries){const tab=line.indexOf("\t"),metadata=line.slice(0,tab),path=line.slice(tab+1);
  if(metadata.startsWith("120000 ")||metadata.startsWith("160000 ")||forbiddenPath(path))throw Error("Prohibited tracked package path: "+path);}
 const temp=mkdtempSync(join(tmpdir(),"waypoint-package-"));
 try{
  const root=join(temp,"waypoint-tournament"),archive=join(temp,"source.tar");
  mkdirSync(root);
  execFileSync("git",["archive","--format=tar","--output="+archive,ref],{cwd:repo});
  execFileSync("tar",["-xf",archive,"-C",root]);
  for(const path of requiredSourcePaths)if(!existsSync(join(root,path)))throw Error("Incomplete source archive: "+path);
  // Do not ship an active config that can target WPU's Worker, R2 or D1.
  writeFileSync(join(root,"wrangler.jsonc"),JSON.stringify(neutralWrangler(),null,2)+"\n");
  if(existsSync(join(root,".github","workflows"))){
   renameSync(join(root,".github","workflows"),join(root,".github","reference-workflows"));
  }
  // These are reference source files, not active deployment instructions.
  mkdirSync(join(root,"standalone"),{recursive:true});
  writeFileSync(join(root,"standalone","START-HERE.md"),`# Waypoint Event Management System powered by OurOwn\n\nSource revision: \`${resolved}\`\n\nThis is the complete shared application source: registration, organisers, players, draws, scheduling, officiating, team formats, scoring, verification, public event pages, displays, backend routes, database DDL, assets, fixtures and tests. No live database or credentials are exported.\n\n## First steps\n\n1. Use Node 24; run npm ci and npm run build.\n2. Run npm run test:tournament against disposable fixtures only. Some release tests inspect canonical workflow locations; the reference workflows are deliberately inactive in this package. Review and install only workflows suitable for your own instance before running those release checks.\n3. Read AGENTS.md, docs/product/WPU-TOURNAMENT-MANAGEMENT-BLUEPRINT.md and docs/engineering/WAYPOINT-STANDALONE-HANDOVER.md.\n4. The supplied wrangler.jsonc is intentionally local/unprovisioned. Do not deploy it remotely. Allocate distinct Worker, D1, cache and rate-limit resources and use the existing planInstanceDeployment helper. Never copy production WPU resources/credentials, seed real players, run WPU production migration scripts, or activate WPU-only fixtures.\n5. Use the instance manifest for theme and navigation; replace presentation components freely without altering sporting rules, server permission checks or API contracts. A separate host must arrange its own identities, secrets, migration review, domain, mail and integration credentials.\n6. WPU sanctions and ranking rights are not inherited. Waypoint MCP onboarding and external deployment are separate, not performed by this archive.\n\nThe WPU-specific reference materials, legal/brand assets and inactive historic deployment workflows remain for maintainers; review/remove host-specific content and licensing before redistribution. This is a source handover, not a provisioned release.\n`);
  const files=manifestFiles(root);
  writeFileSync(join(root,"standalone","SOURCE-MANIFEST.json"),JSON.stringify({version:1,product:"Waypoint Event Management System powered by OurOwn",sourceRevision:resolved,deployable:false,productionDataIncluded:false,files},null,2)+"\n");
  mkdirSync(dirname(output),{recursive:true});
  const packaged=join(temp,"package.tar.gz");
  execFileSync("tar",["-czf",packaged,"-C",temp,"waypoint-tournament"]);
  // exclusive copy prevents overwriting an existing release
  writeFileSync(output,readFileSync(packaged),{flag:"wx"});
  return {revision:resolved,files:files.length,sha256:sha(readFileSync(output)),output};
 }finally{rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [ref,out,...extra]=process.argv.slice(2);
 if(!ref||!out||extra.length)throw Error("Usage: node scripts/waypoint-standalone-package.mjs <commit-sha> <new-package.tar.gz>");
 console.log(JSON.stringify(packageRevision({ref,out})));
}
