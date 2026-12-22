"use client";
import {useScoringRosterLocale} from "./scoring-roster-locale";


import { useRef,useState } from "react";
import { ORGANISER_CSV_HEADER, EXTERNAL_CSV_LIMIT } from "@/lib/entries/external-csv";

import { isIndividualEntryKind } from "@/lib/events/competition";

export default function ExternalRosterImport({event,division,onDone,onCancel}:{event:string;division:{id:string;name:string;kind:string};onDone:(message:string)=>void;onCancel:()=>void}){
  const {t,locale,message:localMessage}=useScoringRosterLocale();
  const doubles=!isIndividualEntryKind(division.kind);
  const template="/templates/wpu-"+(doubles?"doubles":"singles")+"-roster";
  const [csv,setCsv]=useState(ORGANISER_CSV_HEADER+"\n");
  const [preview,setPreview]=useState<{receipt:string;preview:string[]}>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  function edit(value:string){setCsv(value);setPreview(undefined);setError("");}
  async function loadFile(file:File){
    setBusy(true);setError("");setPreview(undefined);
    try{
      if(file.size>128000)throw new Error("Choose a roster file under 128 KB.");
      let text:string;
      if(file.name.toLowerCase().endsWith(".xlsx")){
        const {readSheet}=await import("read-excel-file/browser");
        const rows=await readSheet(file,"Roster");
        text=rows.filter(row=>row.some(cell=>cell!=null&&cell!=="")).map(row=>Array.from({length:Math.max(6,row.length)},(_,i)=>{
          const cell=row[i];
          const value=cell instanceof Date?cell.toISOString().slice(0,10):String(cell??"");
          return /[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;
        }).join(",")).join("\n");
      }else if(file.name.toLowerCase().endsWith(".csv"))text=await file.text();
      else throw new Error("Choose an Excel .xlsx or .csv file.");
      if(text.length>EXTERNAL_CSV_LIMIT)throw new Error("Choose a roster under 32,000 characters.");
      edit(text);
    }catch(err){setError(err instanceof Error&&err.message.startsWith("Choose")?err.message:"Couldn’t read the file. Use the Excel template with its Roster sheet, or upload a CSV.");}
    finally{setBusy(false);}
  }
  async function send(mode:"preview"|"import"){
    if(lock.current||mode==="import"&&!preview)return;
    lock.current=true;setBusy(true);setError("");
    try{
      const r=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,division:division.id,action:mode+"-external",csv,receipt:preview?.receipt})});
      const data=await r.json();
      if(!r.ok){setError(data.error||"Couldn’t import the roster.");return;}
      if(mode==="preview")setPreview({receipt:data.receipt,preview:data.preview});
      else onDone(data.duplicate?"This roster was already imported. Nothing was added.":data.imported+(doubles?(data.imported===1?" pair":" pairs"):(data.imported===1?" player":" players"))+" imported into "+division.name+".");
    }catch{setError("Couldn’t confirm the request. Retry the same roster without editing it.");}
    finally{lock.current=false;setBusy(false);}
  }
  return <div className="es-reg-card es-fields">
    <p>{t("Add entries from a spreadsheet. No WPU accounts are created and WPU sign-ups stay closed.")}</p>
    <div className="es-reg-actions">
      <a className="es-secondary" href={template+".xlsx"} download>{t("Download Excel template")}</a>
      <a className="es-secondary" href={template+".csv"} download>{t("Download CSV template")}</a>
    </div>
    <label>{t("Upload Excel or CSV")}<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];if(file)void loadFile(file);}}/></label>
    <label>{t("Roster CSV")}<textarea rows={7} value={csv} maxLength={EXTERNAL_CSV_LIMIT} disabled={busy} onChange={e=>edit(e.target.value)} spellCheck={false}/></label>
    <p className="es-comp-help">{doubles?t("Give both players the same team ID. "):t("Leave team ID empty. ")}{t("Reuse a source player ID across divisions when available. Date of birth is private and required only for age-restricted play. Don’t include contact or payment details.")}</p>
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    {preview&&<section aria-label={t("Roster preview")}>
      <h2>{locale==="zh-Hans"?`审核 ${preview.preview.length} ${doubles?"对组合":"名球员"}`:`Review ${preview.preview.length} ${doubles?(preview.preview.length===1?"pair":"pairs"):(preview.preview.length===1?"player":"players")}`}</h2>
      <p>{t("Check names and pairs before confirming. You can correct pinyin in the player list after importing. The preview hasn’t changed the roster.")}</p>
      <ul>{preview.preview.map((name,index)=><li key={index}>{name}</li>)}</ul>
    </section>}
    <div className="es-reg-actions">
      <button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
      <button className="es-primary" type="button" disabled={busy} onClick={()=>void send(preview?"import":"preview")}>{preview?t("Confirm roster import"):t("Preview roster")}</button>
    </div>
  </div>;
}


