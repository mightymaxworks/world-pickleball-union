import assert from "node:assert/strict";
import test from "node:test";
import {singlesRunEnabled} from "../src/lib/tournaments/entrant.ts";

test("the production singles switch can enable exactly one event",()=>{
  const key=Symbol.for("__cloudflare-context__"),original=globalThis[key];
  try{
    globalThis[key]={env:{WPU_SINGLES_RUN_ENABLED:"false",WPU_LIVE_SINGLES_EVENT_ID:"approved"}};
    assert.equal(singlesRunEnabled("approved"),true);
    assert.equal(singlesRunEnabled("another"),false);
    assert.equal(singlesRunEnabled(),false);
    globalThis[key].env.WPU_LIVE_SINGLES_EVENT_ID="";
    assert.equal(singlesRunEnabled("approved"),false);
  }finally{globalThis[key]=original;}
});
