import { useEffect, useRef, useState } from "react";
import { parseOutcome, type Outcome } from "@/lib/tournaments/round-robin";

export default function ScoreEditor({names,previous,busy,onCancel,onSave}:{names:[string,string];previous?:Outcome;busy:boolean;onCancel:()=>void;onSave:(outcome:Outcome,reason:string)=>void}) {
  const [kind,setKind]=useState<"score"|"walkover">(previous?.kind??"score");
  const [a,setA]=useState(previous?.kind==="score"?String(previous.a):"");
  const [b,setB]=useState(previous?.kind==="score"?String(previous.b):"");
  const [winner,setWinner]=useState<"a"|"b"| "">(previous?.kind==="walkover"?previous.winner:"");
  const [reason,setReason]=useState("");
  const [error,setError]=useState("");
  function save(){
    const candidate:Outcome|{kind:"walkover";winner:""}=kind==="score"?{kind,a:a===""?NaN:Number(a),b:b===""?NaN:Number(b)}:{kind,winner};
    const outcome=parseOutcome(candidate);
    if(!outcome){setError("Enter a finished game to 11, win by two, or choose the walkover winner.");return;}
    if(previous&&!reason.trim()){setError("Add a reason for the correction.");return;}
    onSave(outcome,reason.trim());
  }
  const first=useRef<HTMLInputElement>(null);
  useEffect(()=>{first.current?.focus({preventScroll:true});},[]);
  return <form className="es-fields es-run-score" onSubmit={e=>{e.preventDefault();save();}}>
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <label>Outcome<select value={kind} onChange={e=>setKind(e.target.value==="walkover"?"walkover":"score")}><option value="score">Played game</option><option value="walkover">Walkover</option></select></label>
      {kind==="score"?<div className="es-comp-edit-row">
        <label>{names[0]}<input ref={first} type="number" inputMode="numeric" min={0} max={99} required value={a} onChange={e=>setA(e.target.value)}/></label>
        <label>{names[1]}<input type="number" inputMode="numeric" min={0} max={99} required value={b} onChange={e=>setB(e.target.value)}/></label>
      </div>:<label>Winner<select required value={winner} onChange={e=>setWinner(e.target.value as "a"|"b"|"")}><option value="">Choose the winner</option><option value="a">{names[0]}</option><option value="b">{names[1]}</option></select></label>}
      {previous&&<label>Correction reason<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    </fieldset>
    {kind==="score"&&parseOutcome({kind,a:a===""?NaN:Number(a),b:b===""?NaN:Number(b)})&&
      <p role="status"><strong>{names[Number(a)>Number(b)?0:1]} win {Math.max(Number(a),Number(b))}–{Math.min(Number(a),Number(b))}.</strong> Saving updates the standings or knockout.</p>}
    {error&&<p className="es-error" role="alert">{error}</p>}
    <div className="es-reg-actions"><button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="es-primary" type="submit" disabled={busy}>{previous?"Save correction":"Save score"}</button></div>
  </form>;
}
