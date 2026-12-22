import * as displayCopy from "../src/lib/events/display-copy.ts";
import * as communityEvent from "../src/lib/events/community-event.ts";
import * as testEvent from "../src/lib/events/tournament-test-event.ts";
import * as managedPilot from "../src/lib/events/managed-pilot.ts";
import * as acceptanceConsistency from "../src/lib/events/acceptance-consistency.ts";
import * as rehearsalDraft from "../src/lib/rehearsal/draft.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as model from "../src/lib/events/model.ts";
import * as sanction from "../src/lib/events/sanction.ts";
import * as workspace from "../src/lib/events/workspace.ts";
import * as studioMessages from "../src/lib/waypoint/studio-messages.ts";
import * as pilotGuideMessages from "../src/lib/waypoint/pilot-guide-messages.ts";
import * as workspaceGuide from "../src/lib/events/workspace-guide.ts";
import * as competition from "../src/lib/events/competition.ts";

const require=createRequire(import.meta.url);
const source=readFileSync(new URL("../src/app/event-studio/studio.tsx",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
function flatten(node){
 if(Array.isArray(node))return node.flatMap(flatten);
 if(!node||typeof node!=="object")return [];
 return [node,...flatten(node.props?.children)];
}
function element(tree,find){
 const value=flatten(tree).find(find);assert.ok(value,"expected control is present");return value;
}
for(const eventId of ["event","a2d2e9d7-7a58-8000-8000-000000000001"])test("beginner flow requests only a private draft; court planning remains private ("+eventId+")",async()=>{
 const hooks=[];let cursor=0;
 const mockReact={
  useState(input){const i=cursor++;if(!(i in hooks))hooks[i]=typeof input==="function"?input():input;return [hooks[i],value=>{hooks[i]=typeof value==="function"?value(hooks[i]):value;}];},
  useRef(input){const i=cursor++;if(!(i in hooks))hooks[i]={current:input};return hooks[i];},
  useMemo(make){return make();},useEffect(){},useEffectEvent(fn){return fn;},
 };
 const VenuePicker=()=>null;
 const SchedulePlanner=()=>null;
 const posts=[];
 const exports={};
 const org={id:"wpu",name:"World Pickleball Union"};
 vm.runInNewContext(outputText,{
  exports,Intl,crypto,fetch:async(url,options)=>{
    const body=JSON.parse(options.body);posts.push({url,body});
    return {ok:true,json:async()=>({event:{id:eventId,slug:"club-test",organisation:org,revision:1,publishedRevision:null,draft:body.draft}})};
  },
  require(id){
   if(id==="react")return mockReact;
   if(id==="@/lib/events/display-copy")return displayCopy;
   if(id==="@/lib/events/community-event")return communityEvent;
   if(id==="@/lib/events/tournament-test-event")return testEvent;
   if(id==="@/lib/events/managed-pilot")return managedPilot;
   if(id==="@/lib/events/acceptance-consistency")return acceptanceConsistency;
   if(id==="@/lib/events/model")return model;
   if(id==="@/lib/rehearsal/draft")return rehearsalDraft;
   if(id==="@/lib/events/workspace-guide")return workspaceGuide;
   if(id==="@/lib/waypoint/studio-messages")return studioMessages;
   if(id==="@/lib/waypoint/pilot-guide-messages")return pilotGuideMessages;
   if(id==="./creator-locale")return {useCreatorLocale:()=>({t:s=>s,date:model.displayDate,issue:s=>s,newName:d=>d.name})};
   if(id==="./studio-locale")return {useStudioLocale:()=>({locale:"en",messages:studioMessages.studioMessages("en"),brand:"WPU"})};
   if(id==="@/lib/events/workspace.ts")return workspace;
   if(id==="@/lib/events/sanction")return sanction;
   if(id==="@/lib/events/competition")return competition;
   if(id==="./venue-picker")return {default:VenuePicker};
   if(id==="./schedule-planner")return {default:SchedulePlanner};
   if(id==="next/dynamic")return {default:()=>()=>null};
   if(id==="next/link"||id.startsWith("."))return {default:()=>null,WorkspaceStatus:()=>null,WorkspaceNext:()=>null};
   return require(id);
  },
 },{filename:"studio.tsx"});
 const render=(connected=false,realScheduleEvent)=>{cursor=0;return exports.default({organisations:[org],initialEvents:[],connected,realScheduleEvent});};
 element(render(),n=>n.type==="button"&&Array.isArray(n.props.children)&&n.props.children[0]?.props?.children==="Doubles").props.onClick();
 let tree=render();
 assert.ok(flatten(tree).some(x=>x.type==="h1"&&x.props.children==="Start a tournament"));
 assert.ok(!flatten(tree).some(x=>x.type==="button"&&x.props.children==="Review & publish"));
 const input=(match,value)=>element(tree,n=>n.type==="input"&&match(n.props)).props.onChange({target:{value}});
 input(x=>x.placeholder==="e.g. Saturday Club Open","Club Test");
 input(x=>x.type==="date","2026-12-12");
 const picker=element(tree,n=>n.type===VenuePicker);
 assert.equal(picker.props.organisation,"wpu");
 assert.equal(picker.props.required,true);
 picker.props.change("venue","Court Hall");
 tree=render();
 element(tree,n=>n.type==="form").props.onSubmit({preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(posts.length,1);
 assert.equal(posts[0].url,"/api/event-studio");
 assert.equal(posts[0].body.action,"create");
 assert.equal(posts[0].body.draft.title,"Club Test");
 assert.equal(posts[0].body.draft.venue,"Court Hall");
 assert.equal(posts[0].body.draft.venueId,undefined);
 assert.equal(posts[0].body.draft.divisions[0].kind,"doubles");
 assert.equal(posts[0].body.draft.divisions[0].format,"round-robin");
 assert.ok(flatten(render()).some(x=>x.type==="h1"&&x.props.children==="Club Test"));
 const shell=render(true);
 assert.equal(shell.props.title,"Club Test");
 const legacyNav=tree=>flatten(tree).some(x=>x.type==="nav"&&x.props["aria-label"]==="Event workspace");
 assert.equal(legacyNav(shell),false,"connected Home must not mount classic navigation");
 assert.equal(legacyNav(render()),true,"classic remains available on its own");
 shell.props.onSettings();
 assert.equal(legacyNav(render(true)),false);
 assert.ok(flatten(render(true)).some(x=>x.type==="nav"&&x.props["aria-label"]==="Event settings"));
 assert.ok(flatten(render(true)).some(x=>x.type==="button"&&x.props.children==="Programme"));
 assert.equal(typeof shell.props.onPreview,"function");
 assert.equal(typeof shell.props.onReview,"function");
 shell.props.onView("courts");
 render(true).props.onMode("rehearse");
 assert.equal(render(true).props.view,"courts");
 assert.equal(render(true).props.mode,"rehearse");
 assert.equal(legacyNav(render(true)),false,"practice must not mount the classic overview or navigation");
 assert.ok(!flatten(render(true)).some(x=>x.type==="h1"&&x.props.children==="Club Test"));
 assert.equal(render(true).props.canEditPage,false,"practice does not surface public event actions");
 render(true).props.onMode("live");
 assert.equal(render(true).type,shell.type);
 assert.equal(render(true).props.view,eventId==="event"?"courts":"home");
 assert.equal(render(true).props.division,"","an unpublished draft is not an eligible Live division");
 render(true).props.onMode("prepare");
 assert.equal(render(true).props.division,posts[0].body.draft.divisions[0].id);
 assert.equal(posts.length,1,"switching views and modes should not send a mutation");
 // Exercise the special venue/shared-courts route that previously hid the private plan.
 const draftBoard=render(true,eventId);
 draftBoard.props.onView("courts");
 const privateBoard=render(true,eventId);
 assert.equal(privateBoard.props.mode,"prepare");
 const planner=element(privateBoard,n=>n.type===SchedulePlanner);
 assert.equal(planner.props.active,true);
 assert.equal(planner.props.privateCourtPlan,true);
 assert.equal(planner.props.published,false);
 assert.ok(!flatten(privateBoard).some(n=>n.type==="button"&&n.props.children==="Publish schedule"));
 const venue=element(privateBoard,n=>n.type==="button"&&n.props.children==="Venue setup");
 venue.props.onClick();
 const venueBoard=render(true,eventId);
 assert.equal(element(venueBoard,n=>n.type===SchedulePlanner).props.active,true);
 element(venueBoard,n=>n.type==="button"&&n.props.children==="Back to court board").props.onClick();
 assert.equal(element(render(true,eventId),n=>n.type===SchedulePlanner).props.privateCourtPlan,true);
 assert.equal(posts.length,1,"private court navigation does not publish, launch, or mutate the event");
});


