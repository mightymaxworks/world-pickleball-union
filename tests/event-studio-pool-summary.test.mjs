import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { leagueStandings } from "../src/lib/tournaments/league.ts";

const source=readFileSync(new URL("../src/app/event-studio/pool-standings-summary.tsx",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
const exports={};
vm.runInNewContext(outputText,{exports,require:createRequire(import.meta.url)});
const entries=[{id:"a",name:"Lee / Tan"},{id:"b",name:"Ng / Lau"}];
const render=(props)=>renderToStaticMarkup(createElement(exports.default,{name:"Pool A",...props}));

test("unplayed pools show teams and zero scores without suggesting a rank",()=>{
  const html=render({rows:leagueStandings(entries,[],{complete:false})});
  assert.match(html,/<caption[^>]*>Pool A standings<\/caption>/);
  assert.match(html,/<td>—<\/td><th scope="row">Lee \/ Tan<\/th><td>0–0<\/td><td>0<\/td>/);
  assert.doesNotMatch(html,/Advances|Court|Schedule|vs/);
});

test("compact standings show result order, win and loss, league points and qualifiers",()=>{
  const rows=leagueStandings(entries,[{a:"a",b:"b",winner:"b",pointsA:7,pointsB:11}],{
    complete:true,scoring:{mode:"league",win:3,loss:1}
  });
  const html=render({rows,leaguePoints:true,advances:new Set(["b"])});
  assert.match(html,/<td>1<\/td><th scope="row">Ng \/ Lau<small[^>]*>Advances<\/small><\/th><td>1–0<\/td><td>3<\/td>/);
  assert.match(html,/<td>2<\/td><th scope="row">Lee \/ Tan<\/th><td>0–1<\/td><td>1<\/td>/);
  assert.doesNotMatch(html,/Court|Schedule|vs/);
});
