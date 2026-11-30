import assert from "node:assert/strict";
import {test} from "node:test";
import {connectedWorkspaceIsDefault,readWorkspacePosition,workspaceDivisionId} from "../src/lib/events/workspace.ts";

test("the new Studio is the standard route, with only an explicit classic fallback",()=>{
 assert.equal(connectedWorkspaceIsDefault(undefined),true);
 assert.equal(connectedWorkspaceIsDefault("connected"),true);
 assert.equal(connectedWorkspaceIsDefault("classic"),false);
 assert.equal(connectedWorkspaceIsDefault(["classic","connected"]),true);
});

test("restore view preferences without reopening an unpublished event in Live",()=>{
 const last={mode:"live",view:"courts",division:"open"};
 assert.deepEqual(readWorkspacePosition(JSON.stringify(last),true),last);
 assert.deepEqual(readWorkspacePosition(JSON.stringify(last),false),{mode:"prepare",view:"home",division:"open"});
 assert.equal(readWorkspacePosition("bad",true),null);
 assert.equal(readWorkspacePosition(JSON.stringify({...last,mode:"wrong"}),true),null);
});

test("live selection only uses divisions eligible on the server, not the draft list",()=>{
 const eligible=[{id:"old",name:"Existing published division"},{id:"open",name:"Open"}];
 assert.equal(workspaceDivisionId(eligible,"open"),"open");
 assert.equal(workspaceDivisionId(eligible,"draft-only"),"old");
 assert.equal(workspaceDivisionId([],"draft-only"),"");
});
