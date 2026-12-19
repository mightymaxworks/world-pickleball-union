import test from "node:test";
import assert from "node:assert/strict";
import {lineupDeadlineText} from "../src/lib/team-events/lineup-deadline-display.ts";
test("captain deadlines explicitly distinguish device and venue time",()=>{
 const date="2027-02-05T18:30:00Z";
 const dual=lineupDeadlineText(date,"Asia/Thimphu","Asia/Singapore");
 assert.match(dual,/6 Feb 2027, 02:30 · Your time \(Asia\/Singapore\)/);
 assert.match(dual,/6 Feb 2027, 00:30 venue time \(Asia\/Thimphu\)/);
 assert.match(lineupDeadlineText(date,"Asia/Thimphu","Asia/Thimphu"),/Your time \/ venue time/);
 assert.equal(lineupDeadlineText("invalid","UTC","UTC"),"Deadline unavailable");
 assert.match(lineupDeadlineText(date,"Invalid/Zone","Invalid/Zone"),/18:30 · Your time \(UTC\)/);
 assert.doesNotMatch(lineupDeadlineText(date,undefined,"Asia/Singapore"),/venue time/);
});

