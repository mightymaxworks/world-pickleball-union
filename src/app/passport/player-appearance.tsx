"use client";
import {usePassportLocale} from "./passport-locale";

import Image from "next/image";
import type {SportingVisibility} from "@/lib/passport/sporting-visibility";
import PublicPortraitConsent from "./public-portrait-consent";
import {useEffect,useState} from "react";
import {avatarChoices,avatarChoicePath,playerAppearancePath,type AvatarChoice,type PlayerAppearance} from "@/lib/passport/appearance-choice";
import {PLAYER_PHOTO_SIZE,PLAYER_PHOTO_MAX_BYTES,PLAYER_PHOTO_SOURCE_LIMIT} from "@/lib/passport/photo-format";

async function preparePhoto(file:File):Promise<Blob>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Choose a JPEG, PNG or WebP photo.");
  if(file.size>PLAYER_PHOTO_SOURCE_LIMIT)throw new Error("Choose a photo smaller than 12 MB.");
  const url=URL.createObjectURL(file);
  try{
    const source=new window.Image();
    source.src=url;
    await source.decode();
    const side=Math.min(source.naturalWidth,source.naturalHeight);
    if(!side)throw new Error("This photo could not be opened.");
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=PLAYER_PHOTO_SIZE;
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Photo preparation is unavailable. Try another browser.");
    ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source,(source.naturalWidth-side)/2,(source.naturalHeight-side)/2,side,side,0,0,canvas.width,canvas.height);
    for(const quality of [.9,.8,.7,.6,.45]){
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
      if(blob&&blob.type==="image/jpeg"&&blob.size<=PLAYER_PHOTO_MAX_BYTES)return blob;
    }
    throw new Error("This photo is too detailed. Try another image.");
  }finally{URL.revokeObjectURL(url);}
}

const avatarDescriptions=[
  "Smiling athlete with dark hair and a lime visor","Athlete with a backward blue cap and beard","Smiling athlete with swept dark hair and zip jacket","Athlete with curly hair and a lime headband",
  "Smiling athlete with short dark hair","Smiling athlete with close-cropped curls","Athlete with dark hair in a high bun","Athlete with a dark quiff and zip jacket",
  "Smiling freckled athlete with auburn hair and lime visor","Athlete with dark curls and a beard","Athlete in a navy sporting headscarf","Smiling older athlete with silver hair"
] as const;

export default function PlayerAppearancePicker({appearance,playerCode,busy,saving,onSave,onPhoto}:{appearance:PlayerAppearance;playerCode:string;busy:boolean;saving:boolean;onSave:(choice:AvatarChoice)=>void;onPhoto:(photo:Blob,sharing?:{public:boolean;key:string})=>void}){
  const {t,message}=usePassportLocale();
  const initial=appearance.photoVersion?"photo" as const:appearance.avatarChoice;
  const [choice,setChoice]=useState<AvatarChoice|"photo">(initial);
  const [file,setFile]=useState<Blob|null>(null);
  const [preview,setPreview]=useState("");
  const [preparing,setPreparing]=useState(false);
  const [error,setError]=useState("");
  const [sharing,setSharing]=useState<SportingVisibility|null|undefined>(),[sharePhoto,setSharePhoto]=useState(false);
  // Re-read eligibility whenever a new photo is chosen; failed or pending
  // visibility checks must never silently create a shared upload.
  useEffect(()=>{if(!file)return;const controller=new AbortController();
    fetch("/api/passport/sporting-visibility",{cache:"no-store",signal:controller.signal})
      .then(r=>r.ok?r.json():null).then((s:SportingVisibility|null)=>{if(!controller.signal.aborted){setSharing(s);setSharePhoto(s?.photoDefault===true);}})
      .catch(()=>{if(!controller.signal.aborted){setSharing(null);setSharePhoto(false);}});
    return()=>controller.abort();
  },[file]);
  const shareKey=sharing?.public&&sharing.url?.startsWith("/players/")?sharing.url.slice(9):undefined;
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  const photoSelected=choice==="photo";
  const changed=photoSelected?!!file:choice!==initial;
  const options=appearance.customImages?avatarChoices:avatarChoices.slice(0,4);
  const busyNow=busy||preparing||!!file&&sharing===undefined;
  const displayPath=photoSelected?(file?preview:playerAppearancePath(appearance,playerCode)):avatarChoicePath(choice,playerCode);
  return <section className="pp-panel" id="player-image" aria-labelledby="pp-appearance-title">
    <div className="pp-section-title"><h2 id="pp-appearance-title">{t("My player image")}</h2></div>
    <form className="pp-appearance-form" onSubmit={e=>{e.preventDefault();if(busyNow||!changed)return;if(choice==="photo"){if(file)onPhoto(file,shareKey?{public:sharePhoto,key:shareKey}:undefined);}else onSave(choice);}}>
      <fieldset disabled={busyNow}>
        <legend className="pp-sr-only">{t("Choose a player image")}</legend>
        <div className="pp-appearance-preview">
          {displayPath&&<Image src={displayPath} width={128} height={128} alt={t("Player image preview")} unoptimized/>}
          <div><strong>{photoSelected?t("Your profile photo"):choice===null?t("Automatic avatar"):t("Avatar")+" "+choice}</strong>
            <p>{preparing?t("Preparing your photo…"):changed?t("Preview · save to update your Passport"):t("Current player image")}</p></div>
        </div>
        {appearance.customImages&&<div className="pp-photo-upload">
          <label htmlFor="pp-photo-file" className="pp-photo-label">{appearance.photoVersion?t("Replace your photo"):t("Upload your own photo")}</label>
          <input id="pp-photo-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
            const next=e.target.files?.[0];e.target.value="";if(!next)return;
            setPreparing(true);setError("");
            try{const prepared=await preparePhoto(next);setSharing(undefined);setFile(prepared);setPreview(URL.createObjectURL(prepared));setChoice("photo");}
            catch(err){setError(err instanceof Error?err.message:"Choose another photo.");}
            finally{setPreparing(false);}
          }}/>
          <p className="pp-help">{t("JPEG, PNG or WebP, up to 12 MB. A square preview is cropped automatically. You can keep a photo private or share it on your public sporting profile and eligible verified results.")}</p>
          {file&&shareKey&&<label className="pp-appearance-automatic"><input type="checkbox" checked={sharePhoto} onChange={e=>setSharePhoto(e.target.checked)}/> {t("Share this photo on my public profile and verified results")}</label>}
          {file&&sharing===null&&<p className="pp-help">{t("Visibility could not be checked. This upload will remain private.")}</p>}
          {file&&sharing&&!shareKey&&<p className="pp-help">{t("Your sporting profile is private. This upload stays private.")}</p>}
          {appearance.photoVersion&&<p className="pp-help">{t("Choose an avatar or Automatic and save to remove your current photo.")}</p>}
          {error&&<p role="alert" className="pp-feedback pp-feedback-error">{message(error)}</p>}
        </div>}
        <fieldset className="pp-avatar-fieldset">
          <legend>{t("Or choose an illustrated avatar")}</legend>
          <div className="pp-appearance-grid">
            {options.map(n=><label key={n} className="pp-appearance-option">
              <Image src={avatarChoicePath(n,playerCode)} width={128} height={128} alt="" unoptimized/>
              <span><input type="radio" name="avatar" aria-label={t("Avatar")+" "+n} aria-describedby={"pp-avatar-desc-"+n} checked={choice===n} onChange={()=>{setChoice(n);setError("");}}/> {t("Avatar")} {n}</span><span className="pp-sr-only" id={"pp-avatar-desc-"+n}>{t(avatarDescriptions[n-1])}</span>
            </label>)}
          </div>
          <label className="pp-appearance-automatic"><input type="radio" name="avatar" checked={choice===null} onChange={()=>{setChoice(null);setError("");}}/> {t("Automatic avatar")}</label>
          {(file||appearance.photoVersion)&&<label className="pp-appearance-automatic"><input type="radio" name="avatar" checked={choice==="photo"} onChange={()=>setChoice("photo")}/> {file?t("Use chosen photo"):t("Use current photo")}</label>}
        </fieldset>
      </fieldset>
      <button type="submit" className="pp-button pp-primary" disabled={busyNow||!changed}>{saving?t("Saving…"):preparing?t("Preparing…"):t("Save player image")}</button>
    </form>
    <PublicPortraitConsent key={appearance.photoVersion??"none"} version={appearance.photoVersion??undefined}/>
  </section>;
}



