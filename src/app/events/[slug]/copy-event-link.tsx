"use client";
import {useState} from "react";
import {usePublicLocale} from "@/app/event-studio/public-locale";
export default function CopyEventLink({slug}:{slug:string}){
 const {t}=usePublicLocale();
 const [link,setLink]=useState(""),[copied,setCopied]=useState(false);
 async function copy(){
  const url=new URL("/events/"+encodeURIComponent(slug),window.location.origin).href;
  setLink(url);setCopied(false);
  try{await navigator.clipboard.writeText(url);setCopied(true);}catch{/* Manual copy remains available. */}
 }
 return <div className="wpe-share-event"><button type="button" className="wpe-button" onClick={copy}>{t("Copy event link")}</button>{link&&<><p role="status">{t(copied?"Event link copied.":"Select and copy the link below.")}</p>{!copied&&<input aria-label={t("Event link")} readOnly value={link} onFocus={e=>e.currentTarget.select()}/>}</>}</div>;
}
