import assert from "node:assert/strict";
import {test} from "node:test";
import {readWorkspacePosition,workspaceDivisionId} from "../src/lib/events/workspace.ts";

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

test("progress keeps practice counts separate from the live event",async()=>{
 const {workspaceMilestones}=await import("../src/lib/events/workspace.ts");
 const simulation={entries:24,groups:6,issues:28,scored:14};
 const actual={checked:8,pairs:8,pools:2,scheduled:8,matches:12,scored:4,qualifiers:0,published:false,correction:false};
 assert.equal(workspaceMilestones("live",undefined,simulation,actual).find(x=>x.view==="courts").detail,"8 of 12 assigned");
 assert.equal(workspaceMilestones("rehearse",undefined,simulation,actual).find(x=>x.view==="courts").detail,"28 practice issues");
 assert.equal(workspaceMilestones("prepare",undefined,simulation,actual).find(x=>x.view==="groups").detail,"6 practice");
});

test("court impact compares times and pairings without counting unchanged slots",async()=>{
 const {compareCourtSlots}=await import("../src/lib/events/workspace.ts");
 const slot=(key,location,assignment="A v B")=>({key,label:key,location,assignment});
 const edited=compareCourtSlots([slot("same","10:00"),slot("changed","11:00"),slot("removed","12:00"),slot("same slot","9:00")],
   [slot("same","10:00"),slot("changed","13:00"),slot("added","15:00"),slot("same slot","9:00","C v D")]);
 assert.equal(edited.total,4);
 assert.ok(edited.changes.some(s=>s.includes("Not assigned")));
 assert.ok(edited.changes.some(s=>s.includes("different pairing")));
 assert.equal(compareCourtSlots([slot("same","10:00")],[slot("same","10:00")]).total,0);
});

test("Rehearse Play has its own view and Courts still maps to the schedule",async()=>{
 const {practiceView,rehearsalView}=await import("../src/lib/events/workspace.ts");
 assert.equal(practiceView("home"),"play");
 assert.equal(rehearsalView("play"),"home");
 assert.equal(practiceView("courts"),"schedule");
 assert.equal(practiceView("draw"),"draws");
 assert.equal(practiceView("results"),"results");
 assert.equal(rehearsalView("results"),"results");
});

test("the five workspace destinations keep old pool locations pointing at Draw",async()=>{
 const {workspaceNavigation,eventView,practiceView}=await import("../src/lib/events/workspace.ts");
 assert.deepEqual(workspaceNavigation.map(v=>v.label),["Overview","Players","Draw","Courts","Results"]);
 assert.equal(readWorkspacePosition(JSON.stringify({mode:"rehearse",view:"groups",division:"a"}),true)?.view,"draw");
 assert.equal(eventView("pools"),"draw");
 assert.equal(eventView("knockout"),"draw");
 assert.equal(eventView("players"),"entries");
 assert.equal(practiceView("entries"),"players");
});


test("bookmark selects a valid division and never restores Live on a private event",async()=>{
 const {workspaceLinkPosition}=await import("../src/lib/events/workspace.ts");
 const divisions=[{id:"a",name:"A"},{id:"b",name:"B"}];
 assert.deepEqual(workspaceLinkPosition({step:"live",view:"courts",division:"b"},false,divisions),{mode:"prepare",view:"courts",division:"b"});
 assert.deepEqual(workspaceLinkPosition({step:"live",view:"groups",division:"b"},true,divisions),{mode:"live",view:"draw",division:"b"});
 assert.deepEqual(workspaceLinkPosition({step:["live"],view:"invalid",division:"foreign"},true,divisions),{mode:"prepare",view:"home",division:"a"});
 assert.deepEqual(workspaceLinkPosition({step:"prepare",view:"results"},false,divisions),{mode:"prepare",view:"home",division:"a"});
});
test("bookmark preserves unrelated query settings and clears stale event state in lobby",async()=>{
 const {workspaceLinkSearch}=await import("../src/lib/events/workspace.ts");
 const search=workspaceLinkSearch("?workspace=mine&event=old&step=live","new",{mode:"prepare",view:"courts",division:"a"});
 assert.equal(search,"?workspace=mine&event=new&step=prepare&view=courts&division=a");
 assert.equal(workspaceLinkSearch(search,null),"?workspace=mine");
 assert.equal(workspaceLinkSearch("?division=old","new",{mode:"prepare",view:"home",division:""}),"?event=new&step=prepare&view=home");
});

test("auth hand-off preserves only validated Event Studio bookmark keys",async()=>{
 const {workspaceAuthPaths}=await import("../src/lib/events/workspace.ts");
 const event="00000000-0000-4000-8000-000000000001",division="00000000-0000-4000-8000-000000000002";
 const isEventId=value=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
 const query={event,step:"live",view:"courts",division,next:"https://attacker.invalid/"};
 const expected="event="+event+"&step=live&view=courts&division="+division;
 assert.deepEqual(workspaceAuthPaths(query,isEventId),{signIn:"/join?mode=login&from=event-studio&"+expected,returnTo:"/event-studio?"+expected});
 assert.deepEqual(workspaceAuthPaths({...query,event:[event,event]},isEventId),{signIn:"/join?mode=login&from=event-studio",returnTo:"/event-studio"});
 assert.equal(workspaceAuthPaths({...query,event:"//attacker.invalid/"},isEventId).returnTo,"/event-studio");
 assert.equal(workspaceAuthPaths({...query,step:["live"],view:"https://attacker.invalid/",division:"bad"},isEventId).returnTo,"/event-studio?event="+event);
});
