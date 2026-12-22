"use client";
import {useRoleLocale} from "../role-locale";


import {seriesLabel} from "@/lib/tournaments/round-robin";
import {useEffect,useRef,useState} from "react";
import type { OfficialFixture } from "@/lib/tournaments/official-reporting";
import type { RallyEvent,Side } from "@/lib/tournaments/rally-score";

type Pending={action:"rally-edit"|"rally-submit";boardRevision:number;receipt:string;rally?:RallyEvent};
export default function RallyDesk({match,changed}:{match:OfficialFixture;changed:(next:OfficialFixture)=>void}){
  const {t,locale,message:localMessage,game:localGame}=useRoleLocale();
  const key="wpu:rally:"+match.event+":"+match.division+":"+match.id;
  const [device,setDevice]=useState(""),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [pending,setPending]=useState<Pending>(),[serve,setServe]=useState<Side>("a"),[a,setA]=useState<0|1>(0),[b,setB]=useState<0|1>(0);
  const lock=useRef(false);
  useEffect(()=>{queueMicrotask(()=>{
    let saved=crypto.randomUUID();
    try{
      saved=(sessionStorage.getItem(key)??saved) as typeof saved;
      sessionStorage.setItem(key,saved);
      const next=sessionStorage.getItem(key+":pending");
      if(next)setPending(JSON.parse(next));
    }catch{/* In-memory scoring remains usable. */}
    setDevice(saved);
  });},[key]);
  async function send(action:"rally-claim"|Pending["action"],draft?:Pending){
    if(lock.current||!device)return;
    lock.current=true;setBusy(true);setMessage("");
    if(draft){
      setPending(draft);
      try{sessionStorage.setItem(key+":pending",JSON.stringify(draft));}catch{}
    }
    try{
      const res=await fetch("/api/event-studio/official",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event:match.event,division:match.division,match:match.id,device,action,...draft})});
      const data=await res.json();
      if(!res.ok){setMessage(data.error);return;}
      if(action==="rally-claim")setConnected(true);
      else{
        setPending(undefined);
        try{sessionStorage.removeItem(key+":pending");}catch{}
      }
      changed(data.match);
      setMessage(action==="rally-submit"?"Score sent to the desk for verification.":"Confirmed by WPU.");
    }catch{setMessage("Not confirmed. Reconnect and retry the saved action.");}
    finally{lock.current=false;setBusy(false);}
  }
  function edit(rally?:RallyEvent){
    if(!match.rally||pending||lock.current)return;
    const action=rally?"rally-edit":"rally-submit";
    void send(action,{action,boardRevision:match.rally.revision,receipt:crypto.randomUUID(),rally});
  }
  const board=match.rally?.board,canEdit=match.status==="playing";
  const player=(side:Side,slot:0|1)=>{
    const name=match.names[side==="a"?0:1];
    return (match.doubles?name.split(" / ")[slot]:name)??name;
  };
  return <section className="es-run-card es-fields" aria-label={t("Point by point")}>
    <h3>{t("Point by point")}</h3><p>{t(seriesLabel(match.format))} · {localGame(match.gameRules)}</p>
    {match.gameRules&&<p>{locale==="zh-Hans"?`每局从 ${match.gameRules.start.join("–")} 开始。`:`Each game starts ${match.gameRules.start.join("–")}.`}</p>}
    {message&&<p role="status">{localMessage(message)}</p>}
    {pending&&<div><p>{t("One action is saved on this device and awaiting confirmation.")}</p>
      <button className="es-primary" disabled={busy||!device} onClick={()=>void send(pending.action,pending)}>{t("Retry saved rally action")}</button>
      <details><summary>{t("Resolve a scoring conflict")}</summary><p>{t("Discarding only removes this local action. If it already reached WPU, it remains in the confirmed score. Check with the desk before continuing.")}</p>
        <button className="es-secondary" disabled={busy} onClick={()=>{try{sessionStorage.removeItem(key+":pending");}catch{}setPending(undefined);setConnected(false);}}>{t("Discard local action")}</button>
      </details>
    </div>}
    {canEdit&&!connected&&!pending&&<button className="es-primary" disabled={busy||!device} onClick={()=>void send("rally-claim")}>{match.rally?.held?t("Resume on this device"):t("Use this device to score")}</button>}
    {board&&<><p className="es-confirmed-score"><strong aria-label={t("Confirmed score")}>{board.score.join(" – ")}</strong> {t("· Confirmed score")}</p>
      {board.games.length>0&&<p>{t("Games ·")} {board.games.map(g=>g.join("–")).join(", ")}</p>}
      {board.server&&<p><strong>{t("Serving")}</strong> · {player(board.server.side,board.server.player)} · {t(board.server.position)}{match.doubles&&match.gameRules?.mode!=="rally"?(locale==="zh-Hans"?" · 发球员 ":" · Server ")+board.server.number:""}</p>}
      {canEdit&&connected&&!pending&&(board.complete?
        <button className="es-primary" disabled={busy} onClick={()=>edit()}>{t("Send score for verification")}</button>:board.current?
        <div className="es-rally-actions">{(["a","b"] as const).map((side,i)=><button className="es-primary" key={side} disabled={busy} onClick={()=>edit({type:"rally",winner:side})}>{match.names[i]} {t("won rally")}</button>)}</div>:
        <div className="es-fields">
          <label>{t("First serving side")}<select value={serve} onChange={e=>setServe(e.target.value as Side)}><option value="a">{match.names[0]}</option><option value="b">{match.names[1]}</option></select></label>
          {match.doubles&&<><label>{t("Side A · Player on the right")}<select value={a} onChange={e=>setA(Number(e.target.value) as 0|1)}><option value={0}>{player("a",0)}</option><option value={1}>{player("a",1)}</option></select></label>
            <label>{t("Side B · Player on the right")}<select value={b} onChange={e=>setB(Number(e.target.value) as 0|1)}><option value={0}>{player("b",0)}</option><option value={1}>{player("b",1)}</option></select></label></>}
          <button className="es-primary" disabled={busy} onClick={()=>edit({type:"game",serve,a,b})}>{t("Start game")}</button></div>)}
      {canEdit&&connected&&!pending&&match.rally?.canUndo&&<button className="es-secondary" disabled={busy} onClick={()=>edit({type:"undo"})}>{t("Undo last rally")}</button>}
    </>}
  </section>;
}

