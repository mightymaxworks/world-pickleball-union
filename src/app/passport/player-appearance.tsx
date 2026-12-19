"use client";

import Image from "next/image";
import {useState} from "react";
import {avatarChoices,avatarChoicePath,type AvatarChoice,type PlayerAppearance} from "@/lib/passport/appearance-choice";

export default function PlayerAppearancePicker({appearance,playerCode,busy,saving,onSave}:{appearance:PlayerAppearance;playerCode:string;busy:boolean;saving:boolean;onSave:(choice:AvatarChoice)=>void}){
  const [choice,setChoice]=useState<AvatarChoice>(appearance.avatarChoice);
  return <section className="pp-panel" aria-labelledby="pp-appearance-title">
    <div className="pp-section-title"><h2 id="pp-appearance-title">My player image</h2></div>
    <p>Choose an illustrated sporting avatar. Your choice is saved to your Passport; it does not change your profile privacy.</p>
    <form className="pp-appearance-form" onSubmit={e=>{e.preventDefault();onSave(choice);}}>
      <fieldset disabled={busy}>
        <legend>Choose your avatar</legend>
        <div className="pp-appearance-grid">
          {avatarChoices.map(n=><label key={n} className="pp-appearance-option">
            <Image src={avatarChoicePath(n,playerCode)} width={128} height={128} alt="" unoptimized/>
            <span><input type="radio" name="avatar" checked={choice===n} onChange={()=>setChoice(n)}/> Avatar {n}</span>
          </label>)}
        </div>
        <label className="pp-appearance-automatic"><input type="radio" name="avatar" checked={choice===null} onChange={()=>setChoice(null)}/> Automatic avatar</label>
      </fieldset>
      <button type="submit" className="pp-button pp-primary" disabled={busy||choice===appearance.avatarChoice}>{saving?"Saving…":"Save player image"}</button>
    </form>
  </section>;
}
