"use client";
import {usePublicLocale} from "@/app/event-studio/public-locale";


import Image from "next/image";
import {useRef,useState} from "react";
import type {ResultShareFacts} from "./result-share-poster";

export default function VerifiedResultShare({facts,path}:{facts:ResultShareFacts;path:string}){
  const {t}=usePublicLocale();
  const [message,setMessage]=useState(""),[manual,setManual]=useState(""),[busy,setBusy]=useState(false);
  const [poster,setPoster]=useState<{src:string;width:number;height:number}>();
  const field=useRef<HTMLInputElement>(null);
  const url=()=>new URL(path,window.location.origin).href;
  async function copy(){
    setManual("");
    try{await navigator.clipboard.writeText(url());setMessage("Results link copied.");}
    catch{setManual(url());setMessage("Select and copy the link below.");}
  }
  async function create(){
    setBusy(true);setMessage("");setManual("");setPoster(undefined);
    try{const {makeResultPoster}=await import("./result-share-poster");setPoster(await makeResultPoster(facts,url()));setMessage("Your podium image is ready to download.");}
    catch(e){setMessage(e instanceof Error?e.message:"Could not create an image. You can still copy the results link.");}
    finally{setBusy(false);}
  }
  return <section className="wp-result-share" aria-label={t("Share verified results")}>
    <h2>{t("Share results")}</h2>
    <div className="wp-result-share-actions">
      <button type="button" className="es-secondary" onClick={()=>void copy()}>{t("Copy results link")}</button>
      {!!facts.entries.length&&<button type="button" className="es-primary" disabled={busy} onClick={()=>void create()}>{busy?t("Creating image…"):t("Create podium image")}</button>}
    </div>
    {message&&<p role="status">{t(message)}</p>}
    {manual&&<label>{t("Verified results link")}<input ref={field} value={manual} readOnly onFocus={()=>field.current?.select()}/></label>}
    {poster&&<div className="wp-result-share-preview">
      <Image src={poster.src} alt={`Verified podium image for ${facts.division}`} width={poster.width} height={poster.height} unoptimized/>
      <p>{t("Only published placings are included. Scan the QR for the latest verified results.")}</p>
      <a className="es-primary" href={poster.src} download="verified-podium.png">{t("Download image")}</a>
    </div>}
  </section>;
}

