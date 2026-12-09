"use client";

import { useRef,useState } from "react";
import { EXTERNAL_CSV_HEADER, EXTERNAL_CSV_LIMIT } from "@/lib/entries/external-csv";

export default function ExternalRosterImport({event,division,onDone,onCancel}:{event:string;division:{id:string;name:string;kind:string};onDone:(message:string)=>void;onCancel:()=>void}){
  const doubles=division.kind==="doubles";
  const [csv,setCsv]=useState(EXTERNAL_CSV_HEADER+"\n");
  const [preview,setPreview]=useState<{receipt:string;preview:string[]}>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const example=doubles?"P-101,Jordan Lee,T-01\nP-102,Kai Wong,T-01":"P-101,Jordan Lee,\nP-102,Kai Wong,";
  function edit(value:string){setCsv(value);setPreview(undefined);setError("");}
  async function send(mode:"preview"|"import"){
    if(lock.current||mode==="import"&&!preview)return;
    lock.current=true;setBusy(true);setError("");
    try{
      const r=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,division:division.id,action:mode+"-external",csv,receipt:preview?.receipt})});
      const data=await r.json();
      if(!r.ok){setError(data.error||"Couldn’t import the roster.");return;}
      if(mode==="preview")setPreview({receipt:data.receipt,preview:data.preview});
      else onDone(data.duplicate?"This roster was already imported. Nothing was added.":data.imported+(doubles?" pairs":" players")+" imported into "+division.name+".");
    }catch{setError("Couldn’t confirm the request. Retry the same roster without editing it.");}
    finally{lock.current=false;setBusy(false);}
  }
  return <div className="es-reg-card es-fields">
    <p>Import confirmed entries from another registration system. No WPU accounts are created and WPU registration stays closed.</p>
    <p>Use the same player ID in every division a player enters. {doubles?"Give each pair two rows with the same team ID.":"Leave the team ID blank for singles."} Don’t include emails, dates of birth or payment details.</p>
    <div className="es-reg-actions"><a className="es-secondary" href={"data:text/csv;charset=utf-8,"+encodeURIComponent(EXTERNAL_CSV_HEADER+"\n"+example+"\n")} download="wpu-roster-template.csv">Download CSV template</a></div>
    <label>Upload CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={async e=>{
      const file=e.currentTarget.files?.[0];if(!file)return;
      if(file.size>128000){setError("Choose a CSV under 32,000 characters.");return;}
      try{const text=await file.text();if(text.length>EXTERNAL_CSV_LIMIT)setError("Choose a CSV under 32,000 characters.");else edit(text);}
      catch{setError("Couldn’t read this file. Paste the CSV below instead.");}
    }}/></label>
    <label>Roster CSV <textarea rows={8} value={csv} maxLength={EXTERNAL_CSV_LIMIT} disabled={busy} onChange={e=>edit(e.target.value)} spellCheck={false}/></label>
    <p className="es-comp-help">You can also paste a sheet or type rows here using the CSV template. The first import is final for this pilot.</p>
    {error&&<p className="es-error" role="alert">{error}</p>}
    {preview&&<section aria-label="Roster preview">
      <h2>Review {preview.preview.length} {doubles?"pairs":"players"}</h2>
      <p>Check names and pairs before confirming. The preview hasn’t changed the roster.</p>
      <ul>{preview.preview.map((name,index)=><li key={index}>{name}</li>)}</ul>
    </section>}
    <div className="es-reg-actions">
      <button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="es-primary" type="button" disabled={busy} onClick={()=>void send(preview?"import":"preview")}>{preview?"Confirm roster import":"Preview roster"}</button>
    </div>
  </div>;
}
