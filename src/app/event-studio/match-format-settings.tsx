"use client";

import {useState} from "react";
import {defaultGameSettings,gameRuleLabel,parseGameSettings,type GameSettings} from "@/lib/events/starting-score";
import {knockoutRuleLabels,seriesLabel,type KnockoutRule,type MatchFormat,type MatchFormats,type ScoreFormat} from "@/lib/tournaments/round-robin";

export type MatchStage="pool"|"knockout";
const presets={standard:defaultGameSettings,rally15:{mode:"rally",target:15,margin:2},rally21:{mode:"rally",target:21,margin:2}} as const;
const defaultFormats:MatchFormats={pool:1,knockout:1};
const presetName=(rule?:GameSettings)=>rule?Object.entries(presets).find(([,setting])=>rule.mode===setting.mode&&rule.target===setting.target&&rule.margin===setting.margin&&!rule.cap)?.[0]??"custom":"standard";

export default function MatchFormatSettings({current=defaultFormats,stages,onSave,busy=false,label="Save match rules",handicapTarget,allowKnockoutRounds=false,showPlacementOption=true}:{
  current?:MatchFormats;stages:readonly MatchStage[];onSave:(formats:MatchFormats)=>void;busy?:boolean;label?:string;handicapTarget?:number|null;allowKnockoutRounds?:boolean;showPlacementOption?:boolean;
}){
  const [formats,setFormats]=useState(current);
  const [custom,setCustom]=useState<Partial<Record<MatchStage,boolean>>>({});
  const invalid=stages.some(stage=>formats.rules?.[stage]&&!parseGameSettings(formats.rules[stage]))||
    Object.values(formats.rounds??{}).some(rule=>!parseGameSettings(rule?.settings));
  function updateRound(key:KnockoutRule,value?:ScoreFormat){
    const rounds={...formats.rounds};
    if(value)rounds[key]=value;else delete rounds[key];
    setFormats({...formats,rounds:Object.keys(rounds).length?rounds:undefined});
  }
  function updateRule(stage:MatchStage,rule?:GameSettings){
    const rules={...formats.rules,[stage]:rule};
    setFormats({...formats,rules:rules.pool||rules.knockout?rules:undefined});
  }
  return <form className="es-fields" onSubmit={e=>{e.preventDefault();if(!invalid)onSave(formats);}}>
    <div className="es-rules-grid">{stages.map(stage=>{
      const stored=formats.rules?.[stage],rule=stored??defaultGameSettings;
      const preset=custom[stage]?"custom":presetName(stored);
      return <fieldset key={stage} className="es-fields es-rules-stage" disabled={busy}>
        <legend>{stage==="pool"?"Pool matches":"Knockout matches"}</legend>
        <label>Number of games<select value={formats[stage]} onChange={e=>setFormats({...formats,[stage]:Number(e.target.value) as MatchFormat})}>
          {([1,3,5] as const).map(games=><option key={games} value={games}>{seriesLabel(games)}</option>)}
        </select></label>
        {handicapTarget?<p>Side-out to {handicapTarget} · win by 2. Change the target in starting scores.</p>:
          <label>Scoring<select value={preset} onChange={e=>{
            const value=e.target.value;
            setCustom({...custom,[stage]:value==="custom"});
            updateRule(stage,value==="custom"?rule:value==="standard"?undefined:presets[value as keyof typeof presets]);
          }}>
            <option value="standard">Side-out to 11</option>
            <option value="rally15">Rally to 15</option>
            <option value="rally21">Rally to 21</option>
            <option value="custom">Custom</option>
          </select></label>}
        {!handicapTarget&&preset==="custom"&&<>
          <label>How points are won<select value={rule.mode} onChange={e=>updateRule(stage,{...rule,mode:e.target.value==="rally"?"rally":"side-out"})}>
            <option value="side-out">Only the serving side scores</option><option value="rally">Every rally scores</option>
          </select></label>
          <div className="es-comp-edit-row">
            <label>Play to<input type="number" min={2} max={97} required value={rule.target||""} onChange={e=>updateRule(stage,{...rule,target:Number(e.target.value)})}/></label>
            <label>Win by<input type="number" min={1} max={3} required value={rule.margin||""} onChange={e=>updateRule(stage,{...rule,margin:Number(e.target.value)})}/></label>
            <label>Score cap <small>Optional</small><input type="number" min={rule.target} max={99} value={rule.cap??""} onChange={e=>updateRule(stage,{...rule,cap:e.target.value?Number(e.target.value):undefined})}/></label>
          </div>
        </>}
        {!handicapTarget&&<p>{gameRuleLabel(rule)}{rule.mode==="rally"?". The rally winner scores and serves next.":""}</p>}
      </fieldset>;
    })}</div>
    {allowKnockoutRounds&&stages.includes("knockout")&&<details className="es-group-editor-section">
      <summary>Rules by knockout round{formats.thirdPlace?" · Third place enabled":""}</summary>
      {showPlacementOption&&<label className="es-run-toggle"><input type="checkbox" checked={!!formats.thirdPlace} onChange={e=>setFormats({...formats,thirdPlace:e.target.checked?true:undefined})}/> Play for third place</label>}
      <p>The semifinal losers play for third place when both semifinals have a match. Each round uses the knockout default until you set its own rules.</p>
      {(["64","32","16","8","4","2",...(formats.thirdPlace?["third-place"]:[])] as KnockoutRule[]).map(key=>{
        const round=formats.rounds?.[key],fallback=formats.rules?.knockout??{...defaultGameSettings,target:handicapTarget??11};
        const rule=round?.settings??fallback;
        return <fieldset key={key} className="es-fields es-rules-stage" disabled={busy}>
          <legend>{knockoutRuleLabels[key]}</legend>
          <label className="es-run-toggle"><input type="checkbox" checked={!!round}
            onChange={e=>updateRound(key,e.target.checked?{bestOf:formats.knockout,settings:fallback}:undefined)}/> Use different rules</label>
          {!round?<small>{seriesLabel(formats.knockout)} · {gameRuleLabel(fallback)}</small>:<>
            <label>Number of games<select value={round.bestOf} onChange={e=>updateRound(key,{...round,bestOf:Number(e.target.value) as MatchFormat})}>
              {([1,3,5] as const).map(n=><option key={n} value={n}>{seriesLabel(n)}</option>)}
            </select></label>
            <label>Scoring<select value={rule.mode} onChange={e=>updateRound(key,{...round,settings:{...rule,mode:e.target.value==="rally"?"rally":"side-out"}})}>
              <option value="side-out">Side-out scoring</option><option value="rally">Rally scoring</option>
            </select></label>
            <div className="es-comp-edit-row">
              <label>Play to<input type="number" required min={2} max={97} value={rule.target||""} onChange={e=>updateRound(key,{...round,settings:{...rule,target:Number(e.target.value)}})}/></label>
              <label>Win by<input type="number" required min={1} max={3} value={rule.margin||""} onChange={e=>updateRound(key,{...round,settings:{...rule,margin:Number(e.target.value)}})}/></label>
              <label>Score cap (optional)<input type="number" min={rule.target} max={99} value={rule.cap??""} onChange={e=>updateRound(key,{...round,settings:{...rule,cap:e.target.value?Number(e.target.value):undefined}})}/></label>
            </div>
            <p>{seriesLabel(round.bestOf)} · {gameRuleLabel(rule)}</p>
          </>}
        </fieldset>;
      })}
    </details>}
    {invalid&&<p className="es-error" role="alert">Choose a target from 2 to 97, a winning margin of 1 to 3, and a cap at or above the target if you use one.</p>}
    <button type="submit" className="es-secondary" disabled={busy||invalid}>{label}</button>
  </form>;
}
