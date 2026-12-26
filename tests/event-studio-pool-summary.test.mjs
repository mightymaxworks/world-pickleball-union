import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { leagueStandings } from "../src/lib/tournaments/league.ts";
import {publicText} from "../src/lib/waypoint/public-messages.ts";
import {operationText,operationPool,scoredCount} from "../src/lib/waypoint/operations-messages.ts";
import * as avatarModule from "../src/lib/tournaments/player-avatar.ts";

let renderLocale="en";
const operationsLocale={useOperationsLocale:()=>({locale:renderLocale,t:text=>operationText(renderLocale,text),pool:name=>operationPool(renderLocale,name),scored:(played,total)=>scoredCount(renderLocale,played,total)})};
const source=readFileSync(new URL("../src/app/event-studio/pool-standings-summary.tsx",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
const exports={};
const require=createRequire(import.meta.url);
const labelModule={};
const labelSource=readFileSync(new URL("../src/app/event-studio/player-label.tsx",import.meta.url),"utf8");
vm.runInNewContext(ts.transpileModule(labelSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:labelModule,require:id=>id==="@/lib/tournaments/player-avatar"?avatarModule:require(id)});
vm.runInNewContext(outputText,{exports,require:id=>id==="./player-label"?labelModule:id==="./operations-locale"?operationsLocale:require(id)});
const entries=[{id:"a",name:"Lee / Tan"},{id:"b",name:"Ng / Lau"}];
const render=(props)=>renderToStaticMarkup(createElement(exports.default,{name:"Pool A",...props}));

test("unplayed pools show teams and blank scores without suggesting a rank",()=>{
  const html=render({rows:leagueStandings(entries,[],{complete:false})});
  assert.match(html,/<caption[^>]*>Pool A standings<\/caption>/);
  assert.match(html,/<td>—<\/td><th scope="row">.*Lee.*Tan.*<\/th><td>—<\/td><td>—<\/td>/);
  assert.match(html,/aria-hidden="true"[^>]*>.*?src="\/player-avatars\/waypoint-1\.webp".*?aria-hidden="true"[^>]*>.*?src="\/player-avatars\/waypoint-2\.webp"/);
  assert.doesNotMatch(html,/Advances|Court|Schedule|vs/);
});

test("compact standings show result order, win and loss, league points and qualifiers",()=>{
  const rows=leagueStandings(entries,[{a:"a",b:"b",winner:"b",pointsA:7,pointsB:11}],{
    complete:true,scoring:{mode:"league",win:3,loss:1}
  });
  const html=render({rows,leaguePoints:true,advances:new Set(["b"])});
  assert.match(html,/title="Pool points">Pts<.*title="Wins and losses">W–L<.*title="Total point difference">\+\/−</);
  assert.match(html,/<td>1<\/td><th scope="row">.*Ng.*Lau.*<small[^>]*>Advances<\/small>.*<\/th><td class="es-pool-points">3<\/td><td>1–0<\/td><td>\+4<\/td>/);
  assert.match(html,/<td>2<\/td><th scope="row">.*Lee.*Tan.*<\/th><td class="es-pool-points">1<\/td><td>0–1<\/td><td>-4<\/td>/);
  assert.doesNotMatch(html,/Court|Schedule|vs/);
});

const receiptSource=readFileSync(new URL("../src/app/event-studio/pool-change.tsx",import.meta.url),"utf8");
const receiptModule={};
vm.runInNewContext(ts.transpileModule(receiptSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,
  {exports:receiptModule,require:id=>id==="./operations-locale"?operationsLocale:require(id)});

test("a swap receipt shows both directions and keeps practice undo separate from live",()=>{
  const change={moves:[{id:"a",name:"Lee / Tan",from:"Pool A",to:"Pool B"},{id:"b",name:"Ng / Lau",from:"Pool B",to:"Pool A"}],
    pools:[{name:"Pool A",size:4},{name:"Pool B",size:4}],impact:{total:2,changes:[],summary:"Moved"}};
  const view=(practice)=>renderToStaticMarkup(createElement(receiptModule.default,{change,practice,onReview:()=>{},onUndo:practice?()=>{}:undefined,onDismiss:()=>{}}));
  assert.match(view(true),/Swap saved in rehearsal/);
  assert.match(view(true),/Lee \/ Tan.*Pool A.*→.*Pool B.*Ng.*Lau.*Pool B.*→.*Pool A/);
  assert.match(view(true),/2 court slots changed in rehearsal. The live event is unchanged./);
  assert.match(view(true),/>Undo</);
  assert.match(view(false),/2 court slots to assign again./);
  assert.doesNotMatch(view(false),/Undo|rehearsal/);
});

test("player labels use a visible slash between partners and no slash for singles or bracket placeholders",()=>{
  const label=(props)=>renderToStaticMarkup(createElement(labelModule.default,props));
  assert.match(label({name:"Yara / Ali"}),/>Yara<.*es-player-separator"> \/ <.*>Ali</);
  assert.doesNotMatch(label({name:"Yara Ali"}),/es-player-separator/);
  assert.equal(label({name:"Winner of Match 7"}),"Winner of Match 7");
  assert.match(label({name:"Doubles",players:[{name:"Yara",photo:"/player-photos/yara.webp"},{name:"Ali"}]}),/\/player-photos\/yara\.webp.*es-player-separator/);
});

test("the result names the winning pair and distinguishes an unsaved score preview",()=>{
  const source=readFileSync(new URL("../src/app/event-studio/match-winner.tsx",import.meta.url),"utf8");
  const winnerModule={};
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,
    {exports:winnerModule,require:id=>id==="./player-label"?labelModule:id==="./public-locale"?{PublicCopy:({text})=>publicText("en",text)}:require(id)});
  const view=(preview)=>renderToStaticMarkup(createElement(winnerModule.default,{name:"Yara / Ali",detail:"Walkover",preview}));
  assert.match(view(true),/role="status".*>Winner preview<.*Yara.*Ali.*Walkover/);
  assert.match(view(false),/>Winner<.*Yara.*Ali.*Walkover/);
  assert.doesNotMatch(view(false),/preview|role="status"/);
});

test("guided pools hide empty stats before play and show provisional standings when scoring starts",()=>{
  const setup=render({simplified:true,leaguePoints:true,rows:leagueStandings(entries,[],{complete:false})});
  assert.match(setup,/>Pool A entries<\/caption>/);
  assert.doesNotMatch(setup,/Place|Pool points|Wins and losses|Total point difference/);
  const rows=leagueStandings(entries,[{a:"a",b:"b",winner:"b",pointsA:7,pointsB:11}],{
    complete:false,scoring:{mode:"league",win:3,loss:0}
  });
  const scores=render({simplified:true,leaguePoints:true,rows,provisional:new Set(["b"])});
  assert.match(scores,/Pool points.*Wins and losses.*Total point difference/);
  assert.match(scores,/Provisional qualifier.*>3<\/td>/);
  assert.doesNotMatch(scores,/>Advances</);
});



test("Mandarin pool tables and move receipt keep the same numbers, player names and actions",()=>{
 renderLocale="zh-Hans";
 try{
  const rows=leagueStandings(entries,[{a:"a",b:"b",winner:"b",pointsA:7,pointsB:11}],{complete:true,scoring:{mode:"league",win:3,loss:1}});
  const html=render({rows,leaguePoints:true,advances:new Set(["b"])});
  assert.match(html,/A 组 排名/);assert.match(html,/小组积分/);assert.match(html,/胜负场数/);assert.match(html,/晋级/);
  assert.match(html,/Ng.*Lau.*>3<.*1–0.*\+4/);
  assert.doesNotMatch(html,/Pool A|Pool points|Wins and losses|Advances/);
  const receipt=renderToStaticMarkup(createElement(receiptModule.default,{change:{moves:[{id:"a",name:"Lee / Tan",from:"Pool A",to:"Pool B"}],pools:[{name:"Pool B",size:4}],impact:{total:1,changes:[],summary:"Moved"}},practice:true,onUndo:()=>{},onDismiss:()=>{}}));
  assert.match(receipt,/已保存移动（演练）/);assert.match(receipt,/Lee \/ Tan.*A 组.*→.*B 组/);assert.match(receipt,/正式赛事保持不变/);assert.match(receipt,/撤销/);
  assert.doesNotMatch(receipt,/Move saved|court slot|Undo|Dismiss/);
 }finally{renderLocale="en";}
});
