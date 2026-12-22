"use client";

import {useCreatorLocale} from "./creator-locale";
import {countbackNames,countbackSteps,isCountback,type LeagueScoring} from "@/lib/tournaments/league";

export function CountbackSummary({scoring,team=false}:{scoring:LeagueScoring;team?:boolean}){
  const {t}=useCreatorLocale();
  if(!scoring.countback)return null;
  return <div className="es-fields">
    <strong>{t(countbackNames[scoring.countback])}</strong>
    <ol>{countbackSteps[scoring.countback].map(step=><li key={step}>{t(team?step.replace("matches","ties").replace("per match","per tie"):step)}</li>)}</ol>
  </div>;
}

export default function PoolScoringSettings({scoring,onChange,team=false,legacyRule}:{
  scoring:LeagueScoring;onChange:(scoring:LeagueScoring)=>void;team?:boolean;legacyRule:string;
}){
  const {t,locale}=useCreatorLocale();
  const unit=team?"tie":"match";
  return <fieldset className="es-fields es-league-settings es-pool-rules">
    <legend>{t("Points and ties")}</legend>
    <div className="es-comp-edit-row">
      <label>{t("Points for a win")}<select value={scoring.win} onChange={e=>{
        const win=Number(e.target.value);
        onChange({...scoring,win,loss:Math.min(scoring.loss,win-1)});
      }}>{Array.from({length:99},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
      <label>{t("Points for a loss")}<select value={scoring.loss} onChange={e=>onChange({...scoring,loss:Number(e.target.value)})}>
        {Array.from({length:scoring.win},(_,i)=><option key={i}>{i}</option>)}
      </select></label>
      <label>{t("When pool points are tied")}<select value={scoring.countback??""} onChange={e=>{
        const {countback:previous,...points}=scoring;
        void previous;
        const value=e.target.value;
        onChange(isCountback(value)?{...points,countback:value}:points);
      }}>
        <option value="">{t("Use standard countback")}</option>
        {Object.entries(countbackNames).map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}
      </select></label>
    </div>
    <section className="es-pool-rule-preview" aria-label={t("Scoring preview")} aria-live="polite">
      <p><strong>{t("Points example")}</strong> · {locale==="zh-Hans"?"两胜一负获得":"2 wins and 1 loss earn"} <strong>{2*scoring.win+scoring.loss} {locale==="zh-Hans"?"小组积分":"pool points"}</strong> (2 × {scoring.win} + {scoring.loss}).</p>
      {scoring.countback?<><CountbackSummary scoring={scoring} team={team}/>
        <p><strong>{t("Tie example")}</strong> · {locale==="zh-Hans"?"A 和 B 小组积分相同，A 赢得"+(team?"团体对抗":"对战")+"。B 总净胜分为 +8，A 为 +4。":"A and B finish level on pool points. A wins their "+unit+". B has a +8 point difference across all games, and A has +4."}
          {" "}<strong>{scoring.countback==="head-to-head"?t("A places first on head-to-head."):t("B places first on overall point difference.")}</strong></p></>:
        <p><strong>{t("Standard countback")}</strong> · {t(legacyRule)}</p>}
    </section>
  </fieldset>;
}
