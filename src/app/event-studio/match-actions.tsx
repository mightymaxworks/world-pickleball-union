"use client";
import {useLiveLocale} from "./live-locale";


import {useState} from "react";

// Court-board controls are handed to the existing match desk, not a second score editor.
// The board still owns schedule previews, conflict checks and revision-protected writes.
export type MatchBoardActions={
  matchCode:string;
  moveLabel?:string;
  move?:()=>void;
  delayLabel?:string;
  delay?:()=>void;
  estimate?:()=>void;
  openDivision:()=>void;
  stream?:string;
  nextScore?:{label:string;advance:()=>Promise<boolean>};
  previousScore?:string;
};

export function QuickMatchActions({board,busy,close}:{board?:MatchBoardActions;busy:boolean;close:()=>void}){
  const {t,locale}=useLiveLocale();
  if(!board?.delay&&!board?.estimate)return null;
  return <div className="es-reg-actions" role="group" aria-label={t("Court timing actions")}>
    {board.delay&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>{close();board.delay!();}}>{board.delayLabel??"Delay from this match"}</button>}
    {board.estimate&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>{close();board.estimate!();}}>{t("Update finish estimate")}</button>}
  </div>;
}

export default function MatchActions({code,board,busy,close}:{code:string;board?:MatchBoardActions;busy:boolean;close:()=>void}){
  const {t,locale}=useLiveLocale();
  const [copyState,setCopyState]=useState("");
  function proceed(action:()=>void){close();action();}
  return <details className="es-match-more">
    <summary>{t("Match options")}</summary>
    <div className="es-fields">
      <p>{t("Match code")} <strong>{code}</strong></p>
      <button type="button" className="es-secondary" disabled={busy} onClick={()=>void navigator.clipboard.writeText(code).then(()=>setCopyState("Match code copied."),()=>setCopyState("Select and copy the match code above."))}>{t("Copy match code")}</button>
      {copyState&&<p role="status">{copyState}</p>}
      {board&&<div className="es-reg-actions">
        {board.move&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>proceed(board.move!)}>{board.moveLabel??"Find a court"}</button>}
        {board.stream&&<a href={board.stream} target="_blank" rel="noreferrer">{t("Watch")}</a>}
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>proceed(board.openDivision)}>{t("Open division")}</button>
      </div>}
    </div>
  </details>;
}

