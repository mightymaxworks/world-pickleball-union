import assert from "node:assert/strict";
import { test } from "node:test";
import { eventAnnouncement, publicEventUrl } from "../src/lib/events/share.ts";

test("public sharing uses the canonical event URL and preserves the local test origin",()=>{
  assert.equal(publicEventUrl("https://www.worldpickleball.world/event-studio","manshi-cup"),"https://worldpickleball.world/events/manshi-cup");
  assert.equal(publicEventUrl("http://localhost:3100","qa-cup"),"http://localhost:3100/events/qa-cup");
});
test("an announcement invites registrations only for currently open divisions",()=>{
  const event={title:"QA Cup",date:"12 December 2030",venue:"Test Hall"},url="https://worldpickleball.world/events/qa";
  assert.equal(eventAnnouncement(event,[],url),"QA Cup\n12 December 2030 · Test Hall\n\nRegistration is not open.\n"+url);
  assert.match(eventAnnouncement(event,["Doubles","Singles"],url),/Registration is open for Doubles, Singles\./);
});
