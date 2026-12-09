import assert from "node:assert/strict";
import { test } from "node:test";
import { blankShareDraft, readShareDraft, shareCaption, staleRegistrationCopy, readShareSuggestion } from "../src/lib/events/share-kit.ts";

test("a saved caption always takes facts and registration status from the current event",()=>{
 const facts={title:"Cup",date:"12 Dec",venue:"Hive",openDivisions:["Doubles"],url:"https://worldpickleball.world/events/cup"};
 assert.match(shareCaption(facts,"See you there","bilingual"),/See you there\n\nRegistration is open for Doubles.\n报名已开放/);
 assert.match(shareCaption({...facts,openDivisions:[]},"See you there","english"),/Registration is not open/);
 assert.equal(staleRegistrationCopy("Register now!",false),true);
 assert.equal(staleRegistrationCopy("立即报名",false),true);
 assert.equal(staleRegistrationCopy("Registration is now closed.",false),false);
 assert.equal(staleRegistrationCopy("Register now!",true),false);
});
test("draft and model outputs are validated before use",()=>{
 const draft={...blankShareDraft,message:"Hello",photo:"data:image/jpeg;base64,YQ==",format:"portrait"};
 assert.deepEqual(readShareDraft(JSON.stringify(draft)),draft);
 assert.deepEqual(readShareDraft(JSON.stringify({...draft,photo:"https://elsewhere/image"})),blankShareDraft);
 assert.equal(readShareSuggestion({response:'{"message":"See you on court!"}'}),"See you on court!");
 assert.equal(readShareSuggestion({response:{message:"Try https://elsewhere.invalid"}}),null);
});
