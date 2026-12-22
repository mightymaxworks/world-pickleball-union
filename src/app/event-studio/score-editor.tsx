
import {useScoringRosterLocale} from "./scoring-roster-locale";
import { defaultGameSettings, parseGameSettings, type GameRules } from "@/lib/events/starting-score";
import { useEffect, useRef, useState } from "react";
import { gamesWon, outcomeGames, outcomeText, outcomeWinner, parseOutcome, seriesLabel, validGame, type MatchFormat, type Outcome, type GameScore, type ScoreFormat } from "@/lib/tournaments/round-robin";
import MatchWinner from "./match-winner";
import PlayerLabel from "./player-label";
import type {CorrectionImpact} from "@/lib/tournaments/score-correction";

export type MatchScoreException={format:ScoreFormat;reason:string};

export default function ScoreEditor({names,previous,format=1,gameRules,busy,onCancel,onSave,reportOnly=false,completedResult=false,confirmCompletedResult=false,allowException=false,recordedException=false,finalResult=false,nextLabel,reviewCorrection,publicRevision,matchCode,onRequestReview}:{names:[string,string];previous?:Outcome;format?:MatchFormat;gameRules?:GameRules;busy:boolean;reportOnly?:boolean;completedResult?:boolean;confirmCompletedResult?:boolean;allowException?:boolean;recordedException?:boolean;finalResult?:boolean;nextLabel?:string;reviewCorrection?:(outcome:Outcome)=>CorrectionImpact;publicRevision?:boolean;matchCode?:string;onRequestReview?:(outcome:Outcome,reason:string)=>void;onCancel:()=>void;onSave:(outcome:Outcome,reason:string,confirmed?:boolean,exception?:MatchScoreException,next?:boolean)=>void}) {
  const {t,locale,message:localMessage,game:localGame}=useScoringRosterLocale();
  const [kind,setKind]=useState<"games"|"walkover">(previous?.kind==="walkover"?"walkover":"games");
  const [rows,setRows]=useState<[string,string][]>(()=>previous&&previous.kind!=="walkover"?outcomeGames(previous).map(([a,b])=>[String(a),String(b)]):[["",""]]);
  const [winner,setWinner]=useState<"a"|"b"| "">(previous?.kind==="walkover"?previous.winner:"");
  const [reason,setReason]=useState("");
  const [error,setError]=useState("");
  const [copyStatus,setCopyStatus]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [override,setOverride]=useState(false);
  const scheduled:ScoreFormat={bestOf:format,settings:{
    mode:gameRules?.mode??defaultGameSettings.mode,target:gameRules?.target??defaultGameSettings.target,
    margin:gameRules?.margin??defaultGameSettings.margin,cap:gameRules?.cap,
  }};
  const [actual,setActual]=useState<ScoreFormat>(scheduled);
  const [exceptionReason,setExceptionReason]=useState("");
  const bestOf=override?actual.bestOf:format;
  const effectiveRules=override?{...actual.settings,start:gameRules?.start??[0,0] as [number,number]}:gameRules;
  const games=rows.map(([a,b]):GameScore=>[a===""?NaN:Number(a),b===""?NaN:Number(b)]);
  const wins=gamesWon(games.filter(([a,b])=>validGame(a,b,effectiveRules)));
  const required=Math.ceil(bestOf/2);
  const canAdd=rows.length<(allowException?5:bestOf)&&(allowException||games.every(([a,b])=>validGame(a,b,effectiveRules))&&!wins.includes(required));
  const outcome=parseOutcome(kind==="walkover"?{kind,winner}:bestOf===1&&rows.length===1?{kind:"score",a:games[0][0],b:games[0][1]}:{kind:"series",games},bestOf,effectiveRules);
  const impact=previous&&outcome&&reviewCorrection?reviewCorrection(outcome):undefined;
  const changed=!!previous&&outcome&&JSON.stringify(previous)!==JSON.stringify(outcome);
  function addGame(){
    if(rows.length>=bestOf||wins.includes(required)){
      setOverride(true);
      setActual({...(override?actual:scheduled),bestOf:rows.length<3?3:5});
    }
    setRows([...rows,["",""]]);setError("");
  }
  const localOutcome=(o:Outcome)=>o.kind==="walkover"?t(outcomeText(o)):locale==="zh-Hans"?outcomeText(o).replace(" in games · "," 局 · "):outcomeText(o);
  const canAdvance=!!nextLabel&&kind==="games"&&!override&&!previous&&!reportOnly&&!completedResult;
  const first=useRef<HTMLInputElement>(null);
  useEffect(()=>{first.current?.focus({preventScroll:true});},[]);
  return <form className="es-fields es-run-score" onSubmit={e=>{
    e.preventDefault();
    if(!outcome){
      setError(allowException&&!override?"Enter a complete result under the scheduled rules, or choose Use different rules for this match.":"Enter valid scores until one side wins enough games.");
      return;
    }
    if(impact&&!impact.ok){setError(impact.message);return;}
    if(previous&&!reason.trim()){setError("Add a reason for the correction.");return;}
    if(confirmCompletedResult&&!confirmed){setError("Confirm that this match has already been played.");return;}
    if(override&&kind==="games"&&(!parseGameSettings(actual.settings)||!exceptionReason.trim())){
      setError("Confirm the scoring format used and enter a reason.");return;
    }
    onSave(outcome,reason.trim(),confirmed,override&&kind==="games"?{format:actual,reason:exceptionReason.trim()}:undefined,(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="next");
  }}>
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <legend>{t(seriesLabel(bestOf))+" · "+localGame(effectiveRules)}</legend>
      {recordedException&&<p>{t("Scored using rules confirmed for this match.")}</p>}
      {gameRules?.start.some(Boolean)&&<p>{locale==="zh-Hans"?`每局从 ${gameRules.start.join("–")} 开始。`:`Each game starts ${gameRules.start.join("–")}.`}</p>}
      {!reportOnly&&!completedResult&&<label>{t("Outcome")}<select value={kind} onChange={e=>{setKind(e.target.value==="walkover"?"walkover":"games");setError("");}}><option value="games">{t("Played match")}</option><option value="walkover">{t("Walkover")}</option></select></label>}
      {kind==="games"?<>
        {rows.map((row,i)=><div key={i} className="es-score-game" role="group" aria-label={locale==="zh-Hans"?`第 ${i+1} 局`:"Game "+(i+1)}>
          <strong>{locale==="zh-Hans"?`第 ${i+1} 局`:"Game "+(i+1)}</strong>
          <div className="es-score-sides">
            {row.map((value,j)=><label key={j}><PlayerLabel name={names[j]}/><input aria-label={locale==="zh-Hans"?`第 ${i+1} 局 · ${names[j]} 比分`:"Game "+(i+1)+" score for "+names[j]} ref={i===0&&j===0?first:undefined}
              type="number" inputMode="numeric" min={gameRules?.start[j]??0} max={99} required value={value} onChange={e=>{setError("");setRows(rows.map((r,n)=>n===i?(j===0?[e.target.value,r[1]]:[r[0],e.target.value]):r));}}/></label>)}
          </div>
        </div>)}
        {bestOf>1&&<p className="es-score-tally" role="status"><strong>{locale==="zh-Hans"?`已赢局数 ${wins.join("–")}`:"Games won "+wins.join("–")}</strong> {locale==="zh-Hans"?` · 先赢 ${required} 局`:` · First to ${required}`}</p>}
        <div className="es-reg-actions">{canAdd&&<button className="es-secondary" type="button" onClick={addGame}>{locale==="zh-Hans"?`添加第 ${rows.length+1} 局`:`Add game ${rows.length+1}`}</button>}
          {rows.length>1&&<button className="es-secondary" type="button" onClick={()=>{setRows(rows.slice(0,-1));setError("");}}>{t("Remove last game")}</button>}</div>
        {allowException&&(!override?<button className="es-secondary" type="button" onClick={()=>{setActual(scheduled);setOverride(true);setError("");}}>{t("Use different rules for this match")}</button>:
          <fieldset className="es-fields es-score-exception">
            <legend>{t("Rules actually played")}</legend>
            <p>{t("These rules apply to this result only. Division rules stay the same.")}</p>
            <label>{t("Match length")}<select value={bestOf} onChange={e=>setActual({...actual,bestOf:Number(e.target.value) as MatchFormat})}>
              {([1,3,5] as const).map(n=><option key={n} value={n}>{t(seriesLabel(n))}</option>)}
            </select></label>
            <label>{t("Scoring method")}<select value={actual.settings.mode} onChange={e=>setActual({...actual,settings:{...actual.settings,mode:e.target.value==="rally"?"rally":"side-out"}})}>
              <option value="side-out">{t("Side-out scoring")}</option><option value="rally">{t("Rally scoring")}</option>
            </select></label>
            <div className="es-comp-edit-row">
              <label>{t("Play to")}<input type="number" min={2} max={97} required value={actual.settings.target||""} onChange={e=>setActual({...actual,settings:{...actual.settings,target:Number(e.target.value)}})}/></label>
              <label>{t("Win by")}<input type="number" min={1} max={3} required value={actual.settings.margin||""} onChange={e=>setActual({...actual,settings:{...actual.settings,margin:Number(e.target.value)}})}/></label>
              <label>{t("Score cap (optional)")}<input type="number" min={actual.settings.target} max={99} value={actual.settings.cap??""} onChange={e=>setActual({...actual,settings:{...actual.settings,cap:e.target.value?Number(e.target.value):undefined}})}/></label>
            </div>
            <label>{t("Why did this match use different rules?")}<input required maxLength={300} value={exceptionReason} onChange={e=>setExceptionReason(e.target.value)}/></label>
            <button className="es-secondary" type="button" onClick={()=>{setOverride(false);setError("");}}>{t("Use scheduled rules")}</button>
          </fieldset>)}
      </>:<label>{t("Winner")}<select required value={winner} onChange={e=>setWinner(e.target.value as "a"|"b"|"")}><option value="">{t("Choose the winner")}</option><option value="a">{names[0]}</option><option value="b">{names[1]}</option></select></label>}
      {confirmCompletedResult&&<label className="es-launch-confirm"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> {t("I confirm this match was played and this is an official result.")}</label>}
      {previous&&<label>{t("Correction reason")}<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    </fieldset>
    {previous&&<section className="es-connected-surface es-fields" aria-label={t("Correction review")}>
      <strong>{t("Recorded result ·")} {localOutcome(previous)}</strong>
      {outcome&&<p>{t("Proposed result ·")} {localOutcome(outcome)}</p>}
      {impact&&changed&&<p role="status">{localMessage(impact.message)}</p>}
      {!!impact?.affectedLabels?.length&&<div><strong>{t("Affected fixtures")}</strong><ul>{impact.affectedLabels.map((label,i)=><li key={i}>{label}</li>)}</ul></div>}
      {impact&&!impact.ok&&changed&&<div className="es-reg-actions">{onRequestReview&&!override&&outcome&&<button className="es-primary" type="button" disabled={busy||!reason.trim()} onClick={()=>onRequestReview(outcome,reason.trim())}>{t("Request official review")}</button>}<button className="es-secondary" type="button" disabled={!reason.trim()} onClick={async()=>{
        try{await navigator.clipboard.writeText([matchCode??"Match score correction",names.join(" vs "),"Recorded: "+outcomeText(previous),"Proposed: "+outcomeText(outcome!),"Reason: "+reason.trim(),impact.message,...(impact.affectedLabels??[])].join("\n"));setCopyStatus("Review details copied. Send them to the authorized tournament official. Nothing has been submitted.");}catch{setCopyStatus("Could not copy. Share the displayed correction details with the tournament official.");}
      }}>{t("Copy details for official review")}</button>{copyStatus&&<p role="status">{localMessage(copyStatus)}</p>}</div>}
      {publicRevision&&<p>{t("The last verified public result remains unchanged until you verify and publish again.")}</p>}
      {!reviewCorrection&&<p>{t("This correction will be processed under the existing match and team review rules.")}</p>}
    </section>}
    {outcome&&<MatchWinner name={names[outcomeWinner(outcome)==="a"?0:1]} detail={localOutcome(outcome)} preview/>}
    {finalResult&&impact?.ok!==false&&<p className="es-score-tally"><strong>{previous?t("Official correction"):t("Official result")}</strong>
      {override&&kind==="games"?t(" · Saving confirms this score as played, even though it differs from the scheduled rules."):t(" · Saving confirms the final result.")}
      {t(" It counts in standings or advancement. Later changes need a correction reason.")}
    </p>}
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    <div className="es-reg-actions"><button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
      <button className="es-primary" type="submit" disabled={busy||impact?.ok===false}>{override&&kind==="games"?t("Save score as played"):previous?t("Save correction"):reportOnly?t("Submit result"):t("Save score")}</button>{canAdvance&&<button className="es-secondary" type="submit" value="next" disabled={busy} aria-describedby="es-next-score-match">{t("Save & next")}</button>}</div>
    {canAdvance&&<p id="es-next-score-match">{t("Next:")} {nextLabel}</p>}
  </form>;
}

