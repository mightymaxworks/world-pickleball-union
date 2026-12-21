import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {exerciseFictionalLedger} from "./community-rewards-fictional-ledger-fixture.mjs";
test("isolated SQLite durable fictional receipts and standings",async t=>{
 const db=new DatabaseSync(":memory:");const key=Symbol.for("__cloudflare-context__");
 globalThis[key]={env:{WPU_DB:{prepare:sql=>({bind:(...args)=>({all:async()=>({results:db.prepare(sql).all(...args)})})})}}};
 t.after(()=>{delete globalThis[key];db.close();});
 await exerciseFictionalLedger(async(sql,...args)=>db.prepare(sql).all(...args),async name=>db.exec(readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8")));
});
