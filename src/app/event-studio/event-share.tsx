import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { displayDate } from "@/lib/events/model";
import { eventAnnouncement, publicEventUrl } from "@/lib/events/share";
import type { EntryWorkspace } from "./entries";

const observeOrigin=()=>()=>{};
const browserOrigin=()=>window.location.origin;
const serverOrigin=()=>"";

export default function EventShare({slug,workspace}:{slug:string;workspace?:EntryWorkspace}) {
  const origin=useSyncExternalStore(observeOrigin,browserOrigin,serverOrigin);
  const [qrOpen,setQrOpen]=useState(false);
  const [qr,setQr]=useState("");
  const [qrError,setQrError]=useState(false);
  const [notice,setNotice]=useState("");
  const [manual,setManual]=useState<{label:string;value:string}>();
  const manualRef=useRef<HTMLTextAreaElement>(null);
  const url=origin?publicEventUrl(origin,slug):"";
  const published=workspace?.share;
  const open=workspace?.registered.filter(r=>r.accepting&&!r.ended&&published?.divisions.includes(r.divisionId))??[];
  const results=published?.results.filter(id=>published.divisions.includes(id))??[];
  const announcement=published&&eventAnnouncement({...published,date:displayDate(published.date)},open.map(r=>r.name),url);
  useEffect(()=>{
    if(!qrOpen||!url)return;
    let stale=false;
    import("qrcode").then(({toDataURL})=>toDataURL(url,{width:512,margin:4,errorCorrectionLevel:"M"}))
      .then(value=>{if(!stale)setQr(value);}).catch(()=>{if(!stale)setQrError(true);});
    return ()=>{stale=true;};
  },[qrOpen,url]);
  useEffect(()=>{if(manual){manualRef.current?.focus();manualRef.current?.select();}},[manual]);
  async function copy(label:string,value:string) {
    setNotice("");setManual(undefined);
    try{await navigator.clipboard.writeText(value);setNotice(label+" copied.");}
    catch{setManual({label,value});setNotice("Select and copy the text below.");}
  }
  return <section className="es-connected-surface es-event-share" aria-labelledby="es-event-share-heading">
    <div className="es-launch-heading"><h2 id="es-event-share-heading">Share event</h2><span className="es-pill">Page public</span></div>
    <p>{open.length?"Registration open for "+open.length+(open.length===1?" division.":" divisions."):published?"Registration is not open. You can still share the event page.":"The public page is ready to share."}</p>
    <div className="es-launch-actions">
      <a className="es-secondary" href={"/events/"+slug} target="_blank" rel="noopener">Open public page</a>
      <button className="es-secondary" type="button" disabled={!url} onClick={()=>void copy("Event link",url)}>Copy link</button>
      <button className="es-secondary" type="button" disabled={!url||!announcement} onClick={()=>{if(announcement)void copy("Announcement",announcement);}}>Copy announcement</button>
      <button className="es-secondary" type="button" disabled={!url} aria-expanded={qrOpen} onClick={()=>{setQrError(false);setQrOpen(v=>!v);}}>{qrOpen?"Hide QR code":"Show QR code"}</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {manual&&<label className="es-share-manual">{manual.label}<textarea ref={manualRef} readOnly value={manual.value} rows={manual.value.includes("\n")?5:2}/></label>}
    {qrOpen&&<div className="es-share-qr">{qr?<><Image unoptimized src={qr} width={168} height={168} alt="QR code for the public event page"/>
      <a className="es-secondary" href={qr} download={slug+"-qr.png"}>Download QR code</a></>:<p role="status">{qrError?"QR code couldn’t load. Close and reopen it to retry.":"Creating QR code…"}</p>}</div>}
    {!!(open.length||results.length)&&<details className="es-share-division-links"><summary>Division links</summary>
      {open.map(r=><div key={r.divisionId}>
        <a href={"/events/"+slug+"/enter/"+r.divisionId} target="_blank" rel="noopener">Register for {r.name}</a>
        <button className="es-back" type="button" disabled={!url} onClick={()=>void copy(r.name+" registration link",url+"/enter/"+r.divisionId)}>Copy registration link</button>
      </div>)}
      {results.map(id=><div key={id}>
        <a href={"/events/"+slug+"/results/"+id} target="_blank" rel="noopener">Results · {workspace?.registered.find(r=>r.divisionId===id)?.name??"View verified results"}</a>
        <button className="es-back" type="button" disabled={!url} onClick={()=>void copy("Results link",url+"/results/"+id)}>Copy results link</button>
      </div>)}
    </details>}
  </section>;
}
