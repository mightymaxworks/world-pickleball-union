"use client";

import Image from "next/image";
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

export default function PlayerAppearancePicker({appearance,playerCode,busy,saving,onSave,onPhoto}:{appearance:PlayerAppearance;playerCode:string;busy:boolean;saving:boolean;onSave:(choice:AvatarChoice)=>void;onPhoto:(photo:Blob)=>void}){
  const initial=appearance.photoVersion?"photo" as const:appearance.avatarChoice;
  const [choice,setChoice]=useState<AvatarChoice|"photo">(initial);
  const [file,setFile]=useState<Blob|null>(null);
  const [preview,setPreview]=useState("");
  const [preparing,setPreparing]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  const photoSelected=choice==="photo";
  const changed=photoSelected?!!file:choice!==initial;
  const options=appearance.customImages?avatarChoices:avatarChoices.slice(0,4);
  const busyNow=busy||preparing;
  const displayPath=photoSelected?(file?preview:playerAppearancePath(appearance,playerCode)):avatarChoicePath(choice,playerCode);
  return <section className="pp-panel" id="player-image" aria-labelledby="pp-appearance-title">
    <div className="pp-section-title"><h2 id="pp-appearance-title">My player image</h2></div>
    <form className="pp-appearance-form" onSubmit={e=>{e.preventDefault();if(busyNow||!changed)return;if(choice==="photo"){if(file)onPhoto(file);}else onSave(choice);}}>
      <fieldset disabled={busyNow}>
        <legend className="pp-sr-only">Choose a player image</legend>
        <div className="pp-appearance-preview">
          {displayPath&&<Image src={displayPath} width={128} height={128} alt="Player image preview" unoptimized/>}
          <div><strong>{photoSelected?"Your profile photo":choice===null?"Automatic avatar":"Avatar "+choice}</strong>
            <p>{preparing?"Preparing your photo…":changed?"Preview · save to update your Passport":"Current player image"}</p></div>
        </div>
        {appearance.customImages&&<div className="pp-photo-upload">
          <label htmlFor="pp-photo-file" className="pp-photo-label">{appearance.photoVersion?"Replace your photo":"Upload your own photo"}</label>
          <input id="pp-photo-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
            const next=e.target.files?.[0];e.target.value="";if(!next)return;
            setPreparing(true);setError("");
            try{const prepared=await preparePhoto(next);setFile(prepared);setPreview(URL.createObjectURL(prepared));setChoice("photo");}
            catch(err){setError(err instanceof Error?err.message:"Choose another photo.");}
            finally{setPreparing(false);}
          }}/>
          <p className="pp-help">JPEG, PNG or WebP, up to 12 MB. A square preview is cropped automatically. Your saved photo stays private unless you explicitly allow it on public verified results.</p>
          {appearance.photoVersion&&<p className="pp-help">Choose an avatar or Automatic and save to remove your current photo.</p>}
          {error&&<p role="alert" className="pp-feedback pp-feedback-error">{error}</p>}
        </div>}
        <fieldset className="pp-avatar-fieldset">
          <legend>Or choose an illustrated avatar</legend>
          <div className="pp-appearance-grid">
            {options.map(n=><label key={n} className="pp-appearance-option">
              <Image src={avatarChoicePath(n,playerCode)} width={128} height={128} alt="" unoptimized/>
              <span><input type="radio" name="avatar" aria-label={"Avatar "+n} aria-describedby={"pp-avatar-desc-"+n} checked={choice===n} onChange={()=>{setChoice(n);setError("");}}/> Avatar {n}</span><span className="pp-sr-only" id={"pp-avatar-desc-"+n}>{avatarDescriptions[n-1]}</span>
            </label>)}
          </div>
          <label className="pp-appearance-automatic"><input type="radio" name="avatar" checked={choice===null} onChange={()=>{setChoice(null);setError("");}}/> Automatic avatar</label>
          {(file||appearance.photoVersion)&&<label className="pp-appearance-automatic"><input type="radio" name="avatar" checked={choice==="photo"} onChange={()=>setChoice("photo")}/> {file?"Use chosen photo":"Use current photo"}</label>}
        </fieldset>
      </fieldset>
      <button type="submit" className="pp-button pp-primary" disabled={busyNow||!changed}>{saving?"Saving…":preparing?"Preparing…":"Save player image"}</button>
    </form>
    <PublicPortraitConsent key={appearance.photoVersion??"none"} version={appearance.photoVersion??undefined}/>
  </section>;
}

