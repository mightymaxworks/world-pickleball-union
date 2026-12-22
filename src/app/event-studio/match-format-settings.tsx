"use client";
import {useCreatorLocale} from "./creator-locale";


import {useState} from "react";
import {defaultGameSettings,parseGameSettings,type GameSettings} from "@/lib/events/starting-score";
import {knockoutRuleLabels,seriesLabel,type KnockoutRule,type MatchFormat,type MatchFormats,type ScoreFormat} from "@/lib/tournaments/round-robin";

export type MatchStage="pool"|"knockout";
const presets={standard:defaultGameSettings,rally15:{mode:"rally",target:15,margin:2},rally21:{mode:"rally",target:21,margin:2}} as const;
const defaultFormats:MatchFormats={pool:1,knockout:1};
const presetName=(rule?:GameSettings)=>rule?Object.entries(presets).find(([,setting])=>rule.mode===setting.mode&&rule.target===setting.target&&rule.margin===setting.margin&&!rule.cap)?.[0]??"custom":"standard";

export default function MatchFormatSettings({current=defaultFormats,stages,onSave,busy=false,label="Save match rules",handicapTarget,allowKnockoutRounds=false,showPlacementOption=true}:{
  current?:MatchFormats;stages:readonly MatchStage[];onSave:(formats:MatchFormats)=>void;busy?:boolean;label?:string;handicapTarget?:number|null;allowKnockoutRounds?:boolean;showPlacementOption?:boolean;
}){
  const {t,locale,game}=useCreatorLocale();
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
        <legend>{stage==="pool"?t("Pool matches"):t("Knockout matches")}</legend>
        <label>{t("Number of games")}<select value={formats[stage]} onChange={e=>setFormats({...formats,[stage]:Number(e.target.value) as MatchFormat})}>
          {([1,3,5] as const).map(games=><option key={games} value={games}>{t(seriesLabel(games))}</option>)}
        </select></label>
        {handicapTarget?<p>{locale==="zh-Hans"?"发球方得分制，"+handicapTarget+" 分 · 净胜 2 分。在起始比分设置中更改目标分数。":"Side-out to "+handicapTarget+" · win by 2. Change the target in starting scores."}</p>:
          <label>{t("Scoring")}<select aria-label={t("Scoring")} value={preset} onChange={e=>{
            const value=e.target.value;
            setCustom({...custom,[stage]:value==="custom"});
            updateRule(stage,value==="custom"?rule:value==="standard"?undefined:presets[value as keyof typeof presets]);
          }}>
            <option value="standard">{t("Side-out to 11")}</option>
            <option value="rally15">{t("Rally to 15")}</option>
            <option value="rally21">{t("Rally to 21")}</option>
            <option value="custom">{t("Custom")}</option>
          </select></label>}
        {!handicapTarget&&preset==="custom"&&<>
          <label>{t("How points are won")}<select value={rule.mode} onChange={e=>updateRule(stage,{...rule,mode:e.target.value==="rally"?"rally":"side-out"})}>
            <option value="side-out">{t("Only the serving side scores")}</option><option value="rally">{t("Every rally scores")}</option>
          </select></label>
          <div className="es-comp-edit-row">
            <label>{t("Play to")}<input type="number" min={2} max={97} required value={rule.target||""} onChange={e=>updateRule(stage,{...rule,target:Number(e.target.value)})}/></label>
            <label>{t("Win by")}<input type="number" min={1} max={3} required value={rule.margin||""} onChange={e=>updateRule(stage,{...rule,margin:Number(e.target.value)})}/></label>
            <label>{t("Score cap")} <small>{t("Optional")}</small><input type="number" min={rule.target} max={99} value={rule.cap??""} onChange={e=>updateRule(stage,{...rule,cap:e.target.value?Number(e.target.value):undefined})}/></label>
          </div>
        </>}
        {!handicapTarget&&<p>{game(rule)}{rule.mode==="rally"?t(". The rally winner scores and serves next."):""}</p>}
      </fieldset>;
    })}</div>
    {allowKnockoutRounds&&stages.includes("knockout")&&<details className="es-group-editor-section">
      <summary>{t("Rules by knockout round")}{formats.thirdPlace?" · "+t("Third place enabled"):""}</summary>
      {showPlacementOption&&<label className="es-run-toggle"><input type="checkbox" checked={!!formats.thirdPlace} onChange={e=>setFormats({...formats,thirdPlace:e.target.checked?true:undefined})}/> {t("Play for third place")}</label>}
      <p>{t("The semifinal losers play for third place when both semifinals have a match. Each round uses the knockout default until you set its own rules.")}</p>
      {(["64","32","16","8","4","2",...(formats.thirdPlace?["third-place"]:[])] as KnockoutRule[]).map(key=>{
        const round=formats.rounds?.[key],fallback=formats.rules?.knockout??{...defaultGameSettings,target:handicapTarget??11};
        const rule=round?.settings??fallback;
        return <fieldset key={key} className="es-fields es-rules-stage" disabled={busy}>
          <legend>{t(knockoutRuleLabels[key])}</legend>
          <label className="es-run-toggle"><input type="checkbox" checked={!!round}
            onChange={e=>updateRound(key,e.target.checked?{bestOf:formats.knockout,settings:fallback}:undefined)}/> {t("Use different rules")}</label>
          {!round?<small>{t(seriesLabel(formats.knockout))} · {game(fallback)}</small>:<>
            <label>{t("Number of games")}<select value={round.bestOf} onChange={e=>updateRound(key,{...round,bestOf:Number(e.target.value) as MatchFormat})}>
              {([1,3,5] as const).map(n=><option key={n} value={n}>{t(seriesLabel(n))}</option>)}
            </select></label>
            <label>{t("Scoring")}<select value={rule.mode} onChange={e=>updateRound(key,{...round,settings:{...rule,mode:e.target.value==="rally"?"rally":"side-out"}})}>
              <option value="side-out">{t("Side-out scoring")}</option><option value="rally">{t("Rally scoring")}</option>
            </select></label>
            <div className="es-comp-edit-row">
              <label>{t("Play to")}<input type="number" required min={2} max={97} value={rule.target||""} onChange={e=>updateRound(key,{...round,settings:{...rule,target:Number(e.target.value)}})}/></label>
              <label>{t("Win by")}<input type="number" required min={1} max={3} value={rule.margin||""} onChange={e=>updateRound(key,{...round,settings:{...rule,margin:Number(e.target.value)}})}/></label>
              <label>{t("Score cap (optional)")}<input type="number" min={rule.target} max={99} value={rule.cap??""} onChange={e=>updateRound(key,{...round,settings:{...rule,cap:e.target.value?Number(e.target.value):undefined}})}/></label>
            </div>
            <p>{t(seriesLabel(round.bestOf))} · {game(rule)}</p>
          </>}
        </fieldset>;
      })}
    </details>}
    {invalid&&<p className="es-error" role="alert">{t("Choose a target from 2 to 97, a winning margin of 1 to 3, and a cap at or above the target if you use one.")}</p>}
    <button type="submit" className="es-secondary" disabled={busy||invalid}>{t(label)}</button>
  </form>;
}
