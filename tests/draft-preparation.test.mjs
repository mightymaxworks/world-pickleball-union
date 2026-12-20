import assert from "node:assert/strict";
import {test} from "node:test";
import {draftPreparation} from "../src/lib/events/draft-preparation.ts";
test("private preparation prioritises unsaved details and missing venue or entries",()=>{
 const facts={dirty:false,venueSaved:true,entriesStarted:true};
 assert.equal(draftPreparation({...facts,issue:"Missing title"}),"setup");
 assert.equal(draftPreparation({...facts,dirty:true}),"setup");
 assert.equal(draftPreparation({...facts,venueSaved:false}),"venue");
 assert.equal(draftPreparation({...facts,entriesStarted:false}),"entries");
 assert.equal(draftPreparation(facts),"courts");
});
test("unknown readiness never triggers publication",()=>{
 for(const venueSaved of [true,false,undefined])for(const entriesStarted of [true,false,undefined]){
   assert.ok(["venue","entries","courts"].includes(draftPreparation({dirty:false,venueSaved,entriesStarted})));
 }
});
