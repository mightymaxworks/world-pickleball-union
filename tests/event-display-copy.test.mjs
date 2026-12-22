import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyDraft,parseDraft,publicProgramme} from "../src/lib/events/model.ts";
import {newDivision} from "../src/lib/events/competition.ts";
import {localizedDivisionName,localizedEventField,withAcceptanceDisplayCopy,parseDisplayCopy} from "../src/lib/events/display-copy.ts";
const id="9ebed5d5-51d0-4477-8110-51a54b30dfbf";
test("legacy draft names stay intact while standard names display in the chosen language",()=>{
 for(const [en,zh] of [["Open singles","公开单打"],["Open doubles","公开双打"],["Open teams","公开团体赛"],["Women’s Singles","女子单打"],["Open mixed doubles","公开混合双打"],["Rotational doubles","轮换双打"]]){
  for(const suffix of [""," 35+"," 50+ 2"," 2"]){
   assert.equal(localizedDivisionName(en+suffix,"zh-Hans"),zh+suffix);
   assert.equal(localizedDivisionName(zh+suffix,"en"),en+suffix);
  }
 }
 assert.equal(localizedDivisionName("Open Doubles","en"),"Open Doubles");
 assert.equal(localizedDivisionName("公开双打 · 曼诗杯","en"),"公开双打 · 曼诗杯");
 const legacy={...emptyDraft(),divisions:[{...newDivision("singles",id,[]),name:"公开单打"}]};
 assert.deepEqual(parseDraft(legacy),legacy);
});
test("authored language versions survive draft and public projection without changing division identity",()=>{
 const d={...emptyDraft(),title:"Test",date:"2027-01-16",venue:"Venue",divisions:[newDivision("singles",id,[])],displayCopy:{"zh-Hans":{title:" 测试 ",venue:" 测试场 ",description:" 测试介绍 ",divisions:{[id]:" 测试组 ","stale":"删除"}}}};
 const parsed=parseDraft(d);assert.ok(parsed);
 assert.deepEqual(parsed.divisions,d.divisions);
 const published=publicProgramme(parsed);
 assert.equal(localizedEventField(published,"title","en"),"Test");
 assert.equal(localizedEventField(published,"title","zh-Hans"),"测试");
 assert.equal(localizedDivisionName(published.divisions[0].name,"zh-Hans",published.displayCopy,id),"测试组");
 assert.deepEqual(published.displayCopy["zh-Hans"].divisions,{[id]:"测试组"});
 assert.equal(parseDraft({...d,displayCopy:{"zh-Hans":{title:42}}}),null);
 assert.equal(parseDraft({...d,displayCopy:{fr:{title:"Bonjour"}}}),null);
 assert.equal(parseDisplayCopy({en:{title:" "}},[]),undefined);
});
test("reserved bilingual acceptance fixture gets a read-only exact-text projection",()=>{
 const en="Fictional WPU acceptance rehearsal only. No official rankings, payments or real competition.";
 const zh="WPU 虚构验收演练，仅供测试，不计正式排名，不收费，不是真实比赛。";
 const draft={...emptyDraft(),title:"[WPU TEST] First End-to-End Acceptance — Fictional Only",venue:"WPU Fictional Acceptance Courts",description:en+" / "+zh};
 assert.equal(withAcceptanceDisplayCopy(draft,false),draft);
 const projected=withAcceptanceDisplayCopy(draft,true);
 assert.equal(localizedEventField(projected,"description","en"),en);
 assert.equal(localizedEventField(projected,"description","zh-Hans"),zh);
 assert.equal(draft.description,en+" / "+zh);
 assert.equal(withAcceptanceDisplayCopy({...draft,title:"Other"},true).displayCopy["zh-Hans"].title,undefined);
 assert.equal(withAcceptanceDisplayCopy({...draft,displayCopy:{en:{title:"Custom"}}},true).displayCopy.en.title,"Custom");
});
