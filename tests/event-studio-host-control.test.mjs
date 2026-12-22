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
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as model from "../src/lib/events/model.ts";
import * as competition from "../src/lib/events/competition.ts";
import * as workspace from "../src/lib/events/workspace.ts";
import * as studioMessages from "../src/lib/waypoint/studio-messages.ts";
import * as pilotGuideMessages from "../src/lib/waypoint/pilot-guide-messages.ts";
import * as workspaceGuide from "../src/lib/events/workspace-guide.ts";
import * as sanction from "../src/lib/events/sanction.ts";

const source=readFileSync(new URL("../src/app/event-studio/studio.tsx",import.meta.url),"utf8");
const require=createRequire(import.meta.url);
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
const exports={};
vm.runInNewContext(outputText,{
 exports,
 require(id){
   if(id==="@/lib/events/display-copy")return displayCopy;
   if(id==="@/lib/events/community-event")return communityEvent;
   if(id==="@/lib/events/tournament-test-event")return testEvent;
   if(id==="@/lib/events/managed-pilot")return managedPilot;
   if(id==="@/lib/events/acceptance-consistency")return acceptanceConsistency;
   if(id==="@/lib/events/model") return model;
   if(id==="@/lib/rehearsal/draft") return rehearsalDraft;
   if(id==="@/lib/events/competition") return competition;
   if(id==="@/lib/events/workspace-guide")return workspaceGuide;
   if(id==="@/lib/waypoint/studio-messages")return studioMessages;
   if(id==="@/lib/waypoint/pilot-guide-messages")return pilotGuideMessages;
   if(id==="./creator-locale")return {useCreatorLocale:()=>({t:s=>s,date:model.displayDate,issue:s=>s,newName:d=>d.name})};
   if(id==="./studio-locale")return {useStudioLocale:()=>({locale:"en",messages:studioMessages.studioMessages("en"),brand:"WPU"})};
   if(id==="@/lib/events/workspace.ts") return workspace;
   if(id==="@/lib/events/sanction") return sanction;
   if(id==="next/dynamic") return {default:()=>()=>null};
   if(id==="../workspace-ui/workspace") return { WorkspaceStatus:({children})=>children, WorkspaceNext:({action})=>action };
   if(id==="./venue-picker" || id==="./multi-division-setup" || id==="./community-event-editor" || id==="./first-tournament-guide" || id==="./other-format-guides" || id==="./event-share" || id==="./event-launch" || id==="./launch-readiness" || id==="./connected-workspace" || id==="./workspace-panel" || id==="next/link" || id==="./programme" || id==="./competition" || id==="./entries" || id==="./event-attention" || id==="./run-tournament" || id==="./live-court-rehearsal" || id==="./schedule-publishing" || id==="./schedule-planner" || id==="./rotation-courts" || id==="./time-select") return {default:()=>null};
   return require(id);
 },
},{filename:"studio.tsx"});
const WPU={id:"wpu",name:"World Pickleball Union"}, Bhutan={id:"bhutan",name:"Bhutan Federation"};
const render=organisations=>renderToStaticMarkup(createElement(exports.default,{organisations,initialEvents:[]}));
test("one workspace shows the host name with no picker",()=>{
 const html=render([WPU]);
 assert.match(html,/<strong>World Pickleball Union<\/strong>/);
 assert.doesNotMatch(html,/<select/);
});
test("multiple eligible hosting workspaces show a labelled picker",()=>{
 const html=render([WPU,Bhutan]);
 assert.match(html,/<label for="es-organisation">Hosting organisation<\/label>/);
 assert.match(html,/<select id="es-organisation">/);
 assert.match(html,/<option value="wpu" selected="">World Pickleball Union<\/option>/);
 assert.match(html,/<option value="bhutan">Bhutan Federation<\/option>/);
});

test("the selected approved workspace shows its own guided home without a preselected event",()=>{
 const pilot={id:testEvent.pilotOrganiserPrefix+"club",name:"New Pilot Club"};
 const html=renderToStaticMarkup(createElement(exports.default,{organisations:[WPU,pilot],initialOrganisationId:pilot.id,initialEvents:[]}));
 assert.match(html,/<h1>Your events<\/h1>/);
 assert.match(html,/Create your first tournament/);
 assert.doesNotMatch(html,/Community events/);
 for(const organisation of [WPU,pilot]){
  const available=renderToStaticMarkup(createElement(exports.default,{organisations:[organisation],initialEvents:[],communityAvailable:true}));
  assert.match(available,/Community events/);
  assert.match(available,/>Clinic</);
  assert.match(available,/>Social</);
  assert.match(available,/>Festival</);
 }
});



