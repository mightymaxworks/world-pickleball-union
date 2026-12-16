import { gameRuleLabel, type GameRules } from "@/lib/events/starting-score";
import { useEffect, useRef, useState } from "react";
import { gamesWon, outcomeGames, outcomeText, outcomeWinner, parseOutcome, seriesLabel, validGame, type MatchFormat, type Outcome, type GameScore } from "@/lib/tournaments/round-robin";
import MatchWinner from "./match-winner";
import PlayerLabel from "./player-label";

export default function ScoreEditor({names,previous,format=1,gameRules,busy,onCancel,onSave,reportOnly=false,completedResult=false,confirmCompletedResult=false}:{names:[string,string];previous?:Outcome;format?:MatchFormat;gameRules?:GameRules;busy:boolean;reportOnly?:boolean;completedResult?:boolean;confirmCompletedResult?:boolean;onCancel:()=>void;onSave:(outcome:Outcome,reason:string,confirmed?:boolean)=>void}) {
  const [kind,setKind]=useState<"games"|"walkover">(previous?.kind==="walkover"?"walkover":"games");
  const [rows,setRows]=useState<[string,string][]>(()=>previous&&previous.kind!=="walkover"?outcomeGames(previous).map(([a,b])=>[String(a),String(b)]):[["",""]]);
  const [winner,setWinner]=useState<"a"|"b"| "">(previous?.kind==="walkover"?previous.winner:"");
  const [reason,setReason]=useState("");
  const [error,setError]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const games=rows.map(([a,b]):GameScore=>[a===""?NaN:Number(a),b===""?NaN:Number(b)]);
  const filled=games.every(([a,b])=>validGame(a,b,gameRules));
  const required=Math.ceil(format/2);
  const canAdd=format>1&&filled&&rows.length<format&&!gamesWon(games).includes(required);
  const outcome=parseOutcome(kind==="walkover"?{kind,winner}:format===1?{kind:"score",a:games[0][0],b:games[0][1]}:{kind:"series",games},format,gameRules);
  const first=useRef<HTMLInputElement>(null);
  useEffect(()=>{first.current?.focus({preventScroll:true});},[]);
  return <form className="es-fields es-run-score" onSubmit={e=>{
    e.preventDefault();
    if(!outcome){setError("Enter scores that follow the match rules until one side wins enough games.");return;}
    if(previous&&!reason.trim()){setError("Add a reason for the correction.");return;}
    if(confirmCompletedResult&&!confirmed){setError("Confirm that this match has already been played.");return;}
    onSave(outcome,reason.trim(),confirmed);
  }}>
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <legend>{seriesLabel(format)+" · "+gameRuleLabel(gameRules)}</legend>
      {gameRules&&<p>Each game starts {gameRules.start.join("–")}.</p>}
      {!reportOnly&&!completedResult&&<label>Outcome<select value={kind} onChange={e=>{setKind(e.target.value==="walkover"?"walkover":"games");setError("");}}><option value="games">Played match</option><option value="walkover">Walkover</option></select></label>}
      {kind==="games"?<>
        {rows.map((row,i)=><div key={i} className="es-score-game">
          <strong>Game {i+1}</strong>
          <div className="es-comp-edit-row">
            {row.map((value,j)=><label key={j}><PlayerLabel name={names[j]}/><input aria-label={"Game "+(i+1)+" score for "+names[j]} ref={i===0&&j===0?first:undefined}
              type="number" inputMode="numeric" min={gameRules?.start[j]??0} max={99} required value={value} onChange={e=>{setError("");setRows(rows.map((r,n)=>n===i?(j===0?[e.target.value,r[1]]:[r[0],e.target.value]):r));}}/></label>)}
          </div>
        </div>)}
        <div className="es-reg-actions">{format>1&&rows.length<format&&(!filled||!gamesWon(games).includes(required))&&<button className="es-secondary" type="button" disabled={!canAdd} onClick={()=>setRows([...rows,["",""]])}>Add game {rows.length+1}</button>}
          {format>1&&!filled&&<small>Complete the current game to add another.</small>}{rows.length>1&&<button className="es-secondary" type="button" onClick={()=>setRows(rows.slice(0,-1))}>Remove last game</button>}</div>
      </>:<label>Winner<select required value={winner} onChange={e=>setWinner(e.target.value as "a"|"b"|"")}><option value="">Choose the winner</option><option value="a">{names[0]}</option><option value="b">{names[1]}</option></select></label>}
      {confirmCompletedResult&&<label className="es-launch-confirm"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirm this match was played and this is an official result.</label>}
      {previous&&<label>Correction reason<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    </fieldset>
    {outcome&&<MatchWinner name={names[outcomeWinner(outcome)==="a"?0:1]} detail={outcomeText(outcome)} preview/>}
    {error&&<p className="es-error" role="alert">{error}</p>}
    <div className="es-reg-actions"><button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="es-primary" type="submit" disabled={busy}>{previous?"Save correction":reportOnly?"Submit result":"Save score"}</button></div>
  </form>;
}
