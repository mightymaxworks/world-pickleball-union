import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {packageRevision,requiredSourcePaths,neutralWrangler} from "../scripts/waypoint-standalone-package.mjs";
test("complete source handover excludes live config, disables active workflows, checks exact revision",()=>{
 const tmp=mkdtempSync(join(tmpdir(),"wp-package-test-"));
 try{
  const source=join(tmp,"git"),out=join(tmp,"handover.tar.gz");mkdirSync(source);
  const git=(...args)=>execFileSync("git",args,{cwd:source,encoding:"utf8"}).trim();
  git("init","-q");git("config","user.name","Fictional");git("config","user.email","fixture@example.test");
  for(const p of requiredSourcePaths){
   const full=join(source,p),dir=p.endsWith(".json")||p.endsWith(".ts")||p.endsWith(".md")?dirname(full):full;
   mkdirSync(dir,{recursive:true});writeFileSync(dir===full?join(full,"fixture.txt"):full,"fictional source");
  }
  mkdirSync(join(source,".github","workflows"),{recursive:true});
  writeFileSync(join(source,".github","workflows","deployment.yml"),"fictional deployment reference");
  writeFileSync(join(source,"wrangler.jsonc"),JSON.stringify({name:"world-pickleball-union",secret:"fictional-example"}));
  git("add",".");git("commit","-qm","fictional source");
  const ref=git("rev-parse","HEAD");
  writeFileSync(join(source,".env"),"SECRET=not-tracked");
  assert.throws(()=>packageRevision({repo:source,ref:"main",out}),/exact/);
  const result=packageRevision({repo:source,ref,out});
  assert.equal(result.revision,ref);assert.match(result.sha256,/^[0-9a-f]{64}$/);
  const extracted=join(tmp,"extracted");mkdirSync(extracted);execFileSync("tar",["-xzf",out,"-C",extracted]);
  const app=join(extracted,"waypoint-tournament");
  const config=JSON.parse(readFileSync(join(app,"wrangler.jsonc"),"utf8"));
  assert.deepEqual(config,neutralWrangler());assert.ok(!existsSync(join(app,".env")));assert.ok(!existsSync(join(app,".github","workflows")));
  assert.ok(existsSync(join(app,".github","reference-workflows","deployment.yml")));
  const manifest=JSON.parse(readFileSync(join(app,"standalone","SOURCE-MANIFEST.json"),"utf8"));
  assert.equal(manifest.sourceRevision,ref);assert.equal(manifest.deployable,false);assert.equal(manifest.productionDataIncluded,false);
  for(const p of requiredSourcePaths)assert.ok(existsSync(join(app,p)),p);
  assert.throws(()=>packageRevision({repo:source,ref,out}),/new/);
  git("add","-f",".env");git("commit","-qm","bad tracked fixture");
  assert.throws(()=>packageRevision({repo:source,ref:git("rev-parse","HEAD"),out:join(tmp,"bad.tar.gz")}),/Prohibited tracked package path/);
 }finally{rmSync(tmp,{recursive:true,force:true});}
});
