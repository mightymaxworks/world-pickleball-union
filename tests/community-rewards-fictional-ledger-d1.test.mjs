import {test} from "node:test";
import {readFileSync} from "node:fs";
import {Miniflare,convertV4MiniflareOptions} from "miniflare";
import {unstable_splitSqlQuery} from "wrangler";
import {exerciseFictionalLedger} from "./community-rewards-fictional-ledger-fixture.mjs";
test("native isolated D1: durable fictional award receipts, atomic replay and protected records",async()=>{
 const worker=new Miniflare(convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('QA only')}}",compatibilityDate:"2026-11-18",d1Databases:{WPU_DB:"community-reward-fictional-ledger-qa"}}));
 const key=Symbol.for("__cloudflare-context__");
 try{
  const db=await worker.getD1Database("WPU_DB");globalThis[key]={env:{WPU_DB:db}};
  const run=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
  const apply=async name=>{for(const sql of unstable_splitSqlQuery(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8")))if(sql.trim())await db.prepare(sql).run();};
  await exerciseFictionalLedger(run,apply);
 }finally{delete globalThis[key];await worker.dispose();}
});
