
import {useCourtLocale} from "./court-locale";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { publicEventUrl } from "@/lib/events/share";
import type { EntryWorkspace } from "./entries";

const ShareKitPanel=dynamic(()=>import("./share-kit-panel"));

const observeOrigin=()=>()=>{};
const browserOrigin=()=>window.location.origin;
const serverOrigin=()=>"";

export default function EventShare({event,slug,workspace,inPanel=false}:{event:string;slug:string;workspace?:EntryWorkspace;inPanel?:boolean}) {
  const {t,locale,date}=useCourtLocale();
  const origin=useSyncExternalStore(observeOrigin,browserOrigin,serverOrigin);
  const [kitOpen,setKitOpen]=useState(false);
  const [notice,setNotice]=useState("");
  const [manual,setManual]=useState<{label:string;value:string}>();
  const manualRef=useRef<HTMLTextAreaElement>(null);
  const url=origin?publicEventUrl(origin,slug):"";
  const published=workspace?.share;
  const open=workspace?.registered.filter(r=>r.accepting&&!r.ended&&published?.divisions.includes(r.divisionId))??[];
  const results=published?.results.filter(id=>published.divisions.includes(id))??[];
  const facts=published&&url?{title:published.title,date:date(published.date),venue:published.venue,openDivisions:open.map(r=>r.name),url}:null;
  useEffect(()=>{if(manual){manualRef.current?.focus();manualRef.current?.select();}},[manual]);
  async function copy(label:string,value:string) {
    setNotice("");setManual(undefined);
    try{await navigator.clipboard.writeText(value);setNotice(locale==="zh-Hans"?label+"已复制。":label+" copied.");}
    catch{setManual({label,value});setNotice("Select and copy the text below.");}
  }
  return <section className="es-connected-surface es-event-share" aria-labelledby={inPanel?undefined:"es-event-share-heading"}>
    {!inPanel&&<div className="es-launch-heading"><h2 id="es-event-share-heading">{t("Share event")}</h2><span className="es-pill">{t("Page public")}</span></div>}
    <p>{open.length?(locale==="zh-Hans"?`已有 ${open.length} 个组别开放报名。`:"Registration open for "+open.length+(open.length===1?" division.":" divisions.")):published?t("Registration is not open. You can still share the event page."):t("The public page is ready to share.")}</p>
    <div className="es-launch-actions">
      <a className="es-secondary" href={"/events/"+slug} target="_blank" rel="noopener">{t("Open public page")}</a>
      <button className="es-secondary" type="button" disabled={!url} onClick={()=>void copy(t("Event link"),url)}>{t("Copy link")}</button>
      <button className="es-primary" type="button" disabled={!facts} onClick={()=>setKitOpen(true)}>{t("Create share kit")}</button>
    </div>
    {notice&&<p role="status">{t(notice)}</p>}
    {manual&&<label className="es-share-manual">{manual.label}<textarea ref={manualRef} readOnly value={manual.value} rows={manual.value.includes("\n")?5:2}/></label>}
    {kitOpen&&facts&&<ShareKitPanel event={event} slug={slug} facts={facts} onClose={()=>setKitOpen(false)}/>}
    {!!(open.length||results.length)&&<details className="es-share-division-links"><summary>{t("Division links")}</summary>
      {open.map(r=><div key={r.divisionId}>
        <a href={"/events/"+slug+"/enter/"+r.divisionId} target="_blank" rel="noopener">{locale==="zh-Hans"?"报名参加 "+r.name:"Register for "+r.name}</a>
        <button className="es-back" type="button" disabled={!url} onClick={()=>void copy(r.name+" "+t("Registration link"),url+"/enter/"+r.divisionId)}>{t("Copy registration link")}</button>
      </div>)}
      {results.map(id=><div key={id}>
        <a href={"/events/"+slug+"/results/"+id} target="_blank" rel="noopener">{t("Results")} · {workspace?.registered.find(r=>r.divisionId===id)?.name??t("View verified results")}</a>
        <button className="es-back" type="button" disabled={!url} onClick={()=>void copy(t("Results link"),url+"/results/"+id)}>{t("Copy results link")}</button>
      </div>)}
    </details>}
  </section>;
}
