
import {useLiveLocale} from "./live-locale";
import {useState} from "react";
import Link from "next/link";
import {officialFlagLabel,outcomeText,type Match} from "@/lib/tournaments/round-robin";

type OfficialControlMatch=Pick<Match,"id"|"finishedAt"|"officialReport"> & {
  official?:{name:string};rally?:{device?:string|boolean};officialFlag?:Pick<NonNullable<Match["officialFlag"]>,"kind">;
};
export default function OfficialMatchControls({match,busy,send,expanded=false}:{match:OfficialControlMatch;busy:boolean;expanded?:boolean;send:(data:Record<string,unknown>)=>void}){
  const {t:tr,locale}=useLiveLocale();
  const [passport,setPassport]=useState("");
  const title=match.official?"Match official · "+match.official.name:"Assign a match official";
  const content=<>
    <p>{tr("Use their WPU Passport ID. The assignment follows this match if it moves.")}</p>
    <Link href="/event-studio/official" target="_blank" rel="noopener">{tr("Open My matches for officials")}</Link>
    {!match.officialReport&&<form className="es-fields" onSubmit={e=>{e.preventDefault();send({action:"official-assign",match:match.id,playerCode:passport});}}>
      <label>{tr("Official’s WPU Passport ID")}<input required maxLength={36} value={passport} onChange={e=>setPassport(e.target.value)} autoCapitalize="characters"/></label>
      <div className="es-reg-actions"><button className="es-secondary" type="submit" disabled={busy}>{match.official?tr("Change official"):tr("Assign official")}</button>
        {match.official&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>send({action:"official-assign",match:match.id,playerCode:""})}>{tr("Remove assignment")}</button>}</div>
    </form>}
    {match.rally?.device&&!match.finishedAt&&<details><summary>{tr("Move scoring to another device")}</summary><p>{tr("The confirmed rallies will stay. The old device can’t send more rallies after release.")}</p>
      <button className="es-secondary" type="button" disabled={busy} onClick={()=>send({action:"rally-release",match:match.id})}>{tr("Release scorer device")}</button></details>}
    {match.officialFlag&&<div>
      <strong>{officialFlagLabel[match.officialFlag.kind]}</strong>
      <button className="es-secondary" type="button" disabled={busy} onClick={()=>send({action:"official-clear-flag",match:match.id})}>{tr("Clear court update")}</button>
    </div>}
  </>;
  return expanded?<section className="es-run-card" aria-label={tr("Official assignment")}><h3>{tr(title)}</h3>{content}</section>:<details><summary>{tr(title)}</summary>{content}</details>;
}

export function OfficialScoreReview({match,busy,send}:{match:Pick<Match,"id"|"officialReport">;busy:boolean;send:(data:Record<string,unknown>)=>void}){
  const {t:tr,locale}=useLiveLocale();
  const [returning,setReturning]=useState(false);
  const [reason,setReason]=useState("");
  const report=match.officialReport;
  if(!report)return null;
  return <section className="es-run-card" aria-label={tr("Official score report")}>
    <h3>{tr("Awaiting desk verification")}</h3><p>{report.name} {tr("reported")} {outcomeText(report.outcome)}.</p>
    <p>{tr("Accepting this score updates standings or the draw. The court is already free.")}</p>
    {!returning?<div className="es-reg-actions">
      <button type="button" className="es-primary" disabled={busy} onClick={()=>send({action:"score",match:match.id,officialReceipt:report.id})}>{tr("Verify reported score")}</button>
      <button type="button" className="es-secondary" disabled={busy} onClick={()=>setReturning(true)}>{tr("Return to official")}</button></div>:
      <form className="es-fields" onSubmit={e=>{e.preventDefault();send({action:"official-return",match:match.id,receipt:report.id,reason});}}>
        <label>{tr("What should the official check?")}<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <div className="es-reg-actions"><button type="submit" className="es-primary" disabled={busy}>{tr("Send back")}</button>
          <button type="button" className="es-secondary" disabled={busy} onClick={()=>setReturning(false)}>{tr("Cancel")}</button></div>
      </form>}
  </section>;
}


