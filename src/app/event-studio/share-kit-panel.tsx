import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { blankShareDraft, MAX_SHARE_MESSAGE, readShareDraft, shareCaption, staleRegistrationCopy, type ShareDraft, type ShareFacts, type ShareFormat, type ShareLanguage, type ShareTone } from "@/lib/events/share-kit";
import WorkspacePanel from "./workspace-panel";
import { makeSharePoster, prepareSharePhoto } from "./share-poster";
import { toDataURL } from "qrcode";

export default function ShareKitPanel({event,slug,facts,onClose}:{event:string;slug:string;facts:ShareFacts;onClose:()=>void}){
  const key="wpu:event-share:v1:"+event;
  const messageId=useId(),formatId=useId(),languageId=useId();
  const [draft,setDraft]=useState(()=>{
    try{return readShareDraft(localStorage.getItem(key));}catch{return {...blankShareDraft};}
  });
  const [feedback,setFeedback]=useState("");
  const [poster,setPoster]=useState<{key:string;src:string}>();
  const [qr,setQr]=useState("");
  const [posterError,setPosterError]=useState("");
  const [photoBusy,setPhotoBusy]=useState(false);
  const [aiBusy,setAiBusy]=useState(false);
  const [suggestion,setSuggestion]=useState<{message:string;language:ShareLanguage}>();
  const [copied,setCopied]=useState("");
  const [manual,setManual]=useState(false);
  const manualCopy=useRef<HTMLTextAreaElement>(null);
  const {title,date,venue,url}=facts;
  const {photo,format,language}=draft;
  const caption=shareCaption(facts,draft.message,language);
  const stale=staleRegistrationCopy(draft.message,!!facts.openDivisions.length);
  const posterKey=JSON.stringify([title,date,venue,url,photo,format,language]);
  const currentPoster=poster?.key===posterKey?poster.src:"";
  useEffect(()=>{
    let cancelled=false;
    makeSharePoster({title,date,venue,url,openDivisions:[]},format,photo,language)
      .then(src=>{if(!cancelled){setPoster({key:posterKey,src});setPosterError("");}})
      .catch(()=>{if(!cancelled)setPosterError("Couldn’t build the poster. Try removing the photo or reopening the share kit.");});
    return ()=>{cancelled=true;};
  },[title,date,venue,url,format,photo,language,posterKey]);
  useEffect(()=>{
    let cancelled=false;
    toDataURL(url,{width:512,margin:4,errorCorrectionLevel:"M"})
      .then(src=>{if(!cancelled)setQr(src);}).catch(()=>{});
    return ()=>{cancelled=true;};
  },[url]);
  useEffect(()=>{if(manual){manualCopy.current?.focus();manualCopy.current?.select();}},[manual]);
  function change(next:Partial<ShareDraft>){setDraft(d=>({...d,...next}));setFeedback("");setCopied("");}
  async function choosePhoto(file:File|undefined){
    if(!file)return;
    setPhotoBusy(true);
    try{change({photo:await prepareSharePhoto(file)});}
    catch(e){setFeedback(e instanceof Error?e.message:"Couldn’t open that photo.");}
    finally{setPhotoBusy(false);}
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(draft));setFeedback("Draft saved on this device.");}
    catch{setFeedback("This browser couldn’t save the draft. You can still copy the caption and download the poster.");}
  }
  async function copy(){
    setManual(false);setCopied("");
    try{await navigator.clipboard.writeText(caption);setCopied("Announcement copied.");}
    catch{setManual(true);setCopied("Select and copy the announcement below.");}
  }
  async function suggest(tone:ShareTone){
    setAiBusy(true);setSuggestion(undefined);setFeedback("");
    try{
      const r=await fetch("/api/event-studio/share-kit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,tone,message:draft.message,language})});
      const body=await r.json();
      if(!r.ok||typeof body.message!=="string"||body.message.length>MAX_SHARE_MESSAGE)throw Error(body.error||"No suggestion came back.");
      setSuggestion({message:body.message,language:tone==="bilingual"?"bilingual":language});
    }catch(e){setFeedback(e instanceof Error?e.message:"AI suggestions are unavailable. You can keep editing.");}
    finally{setAiBusy(false);}
  }

  return <WorkspacePanel title="Share kit" onClose={onClose} className="es-share-kit">
    <p className="es-kit-intro">Make a poster and caption for {title}. Nothing is published or sent from here.</p>
    <div className="es-kit-grid">
      <section className="es-kit-card" aria-label="Poster">
        <div className="es-kit-heading"><p className="es-kicker">01 · Image</p><h3>Poster</h3></div>
        <div className="es-kit-controls">
          <div className="es-kit-field"><label htmlFor={formatId}>Format</label><select id={formatId} value={format} onChange={e=>change({format:e.target.value as ShareFormat})}><option value="square">Square · group chats</option><option value="portrait">Portrait · venue & stories</option></select></div>
          <label>Event photo or logo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={e=>{void choosePhoto(e.currentTarget.files?.[0]);e.currentTarget.value="";}}/></label>
          {photo&&<button className="es-back" type="button" onClick={()=>change({photo:""})}>Remove photo</button>}
        </div>
        {currentPoster?<Image className="es-kit-poster" src={currentPoster} alt={"Poster preview for "+title} width={1200} height={format==="square"?1200:1700} unoptimized/>:
          <p role="status">{posterError||"Preparing poster preview…"}</p>}
        <div className="es-kit-actions">
          {currentPoster&&<a className="es-primary" download={slug+"-"+format+".png"} href={currentPoster}>Download poster</a>}
          {qr&&<a className="es-secondary" download={slug+"-qr.png"} href={qr}>Download plain QR</a>}
        </div>
      </section>
      <section className="es-kit-card" aria-label="Announcement">
        <div className="es-kit-heading"><p className="es-kicker">02 · Caption</p><h3>Announcement</h3></div>
        <div className="es-kit-field"><label htmlFor={languageId}>Language</label><select id={languageId} value={language} onChange={e=>change({language:e.target.value as ShareLanguage})}>
          <option value="english">English</option><option value="bilingual">English + 中文</option>
        </select></div>
        <div className="es-kit-field"><label htmlFor={messageId}>Your message</label><textarea id={messageId} rows={4} maxLength={MAX_SHARE_MESSAGE} value={draft.message} placeholder="Add a personal invitation or a note for players." onChange={e=>change({message:e.target.value})}/></div>
        <div className="es-kit-actions" aria-label="AI suggestions">
          <button className="es-secondary" type="button" disabled={aiBusy} onClick={()=>void suggest("short")}>Suggest short copy</button>
          <button className="es-secondary" type="button" disabled={aiBusy} onClick={()=>void suggest("warm")}>Make it welcoming</button>
          <button className="es-secondary" type="button" disabled={aiBusy} onClick={()=>void suggest("bilingual")}>Draft for WeChat</button>
        </div>
        {aiBusy&&<p role="status">Preparing an AI suggestion…</p>}
        {suggestion&&<div className="es-kit-suggestion"><strong>AI suggestion</strong><p>{suggestion.message}</p><div className="es-kit-actions">
          <button className="es-primary" type="button" onClick={()=>{change(suggestion);setSuggestion(undefined);}}>Use suggestion</button>
          <button className="es-secondary" type="button" onClick={()=>setSuggestion(undefined)}>Dismiss</button>
        </div></div>}
        <div className="es-kit-caption"><strong>Exactly what gets copied</strong>
          <p className="es-kit-facts">Event details and registration status come from the published page.</p>
          <p data-share-caption>{caption}</p></div>
        {stale&&<p className="es-error" role="alert">Registration isn’t open. Remove the sign-up call from your message before copying it.</p>}
        <div className="es-kit-actions">
          <button className="es-primary" disabled={stale} type="button" onClick={()=>void copy()}>Copy announcement</button>
          <button className="es-secondary" type="button" disabled={photoBusy} onClick={save}>Save draft on this device</button>
        </div>
        {copied&&<p role="status">{copied}</p>}
        {manual&&<label className="es-kit-field">Announcement to copy<textarea ref={manualCopy} readOnly rows={6} value={caption}/></label>}
      </section>
    </div>
    {feedback&&<p className="es-kit-feedback" role="status">{feedback}</p>}
  </WorkspacePanel>;
}
