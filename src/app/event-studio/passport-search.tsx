"use client";
import {useScoringRosterLocale} from "./scoring-roster-locale";


import PlayerLabel from "./player-label";
import { useEffect,useRef,useState } from "react";

export type PassportChoice={name:string;code:string};
export function PassportSearch({event,division,onPick}:{event:string;division?:string;onPick:(choice:PassportChoice)=>void}){
  const {t,locale,message:localMessage}=useScoringRosterLocale();
  const [term,setTerm]=useState(""),[result,setResult]=useState<PassportChoice[]>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const current=useRef<AbortController|null>(null);
  useEffect(()=>()=>current.current?.abort(),[]);
  async function search(value=term){
    const q=value.trim();if(q.length<2)return;
    current.current?.abort();const request=new AbortController();current.current=request;
    setBusy(true);setResult(undefined);setError("");
    try{
      const endpoint=division?"/api/event-studio/entries":"/api/event-studio/private-team";
      const r=await fetch(endpoint+"?"+new URLSearchParams({event,...(division?{division}:{}),view:"passport-search",q}),{signal:request.signal});
      const data=await r.json();
      if(!r.ok)throw Error(data.error);
      if(!request.signal.aborted)setResult(data.players);
    }catch(e){if(!request.signal.aborted)setError(e instanceof Error?e.message:"Couldn’t search WPU.");}
    finally{if(!request.signal.aborted)setBusy(false);}
  }
  return <div className="es-fields es-passport-search">
    <label>{t("Name or WPU Passport ID")}<input type="search" maxLength={100} value={term} onChange={e=>{
      current.current?.abort();setTerm(e.target.value);setBusy(false);setResult(undefined);setError("");
    }} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void search();}}}/></label>
    <button type="button" className="es-secondary" disabled={busy||term.trim().length<2} onClick={()=>void search()}>{busy?t("Searching…"):t("Search")}</button>
    {error&&<p role="alert">{localMessage(error)}</p>}
    {result&&<p role="status">{result.length?result.length+" matching players.": t("No matches. Try their full Passport ID or enter the player manually.")}</p>}
    {!!result?.length&&<ul className="es-entry-list">{result.map(p=><li key={p.code}>
      <button type="button" className="es-secondary" onClick={()=>onPick(p)}><PlayerLabel name={p.name}/> <small className="es-passport-code">{p.code}</small></button>
    </li>)}</ul>}
  </div>;
}

