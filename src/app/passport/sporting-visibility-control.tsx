"use client";
import {usePassportLocale} from "./passport-locale";
import {useEffect,useState} from "react";
import Link from "next/link";
import type {SportingVisibility} from "@/lib/passport/sporting-visibility";
export default function SportingVisibilityControl({version}:{version?:string}){
  const {t,message}=usePassportLocale();
  const [status,setStatus]=useState<SportingVisibility>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[birthDate,setBirthDate]=useState("");
  useEffect(()=>{const controller=new AbortController();
    fetch("/api/passport/sporting-visibility",{signal:controller.signal,cache:"no-store"}).then(r=>r.ok?r.json():undefined)
      .then(s=>{if(!controller.signal.aborted)setStatus(s??{available:false,eligible:false,public:false,photoEligible:false,photoPublic:false});}).catch(()=>{if(!controller.signal.aborted)setStatus({available:false,eligible:false,public:false,photoEligible:false,photoPublic:false});});
    return()=>controller.abort();
  },[version]);
  async function update(publicProfile:boolean,photo=false,withBirthDate=false){
    if(busy)return;
    setBusy(true);setNotice("");
    try{const r=await fetch("/api/passport/sporting-visibility",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({public:publicProfile,...(photo&&version?{photoVersion:version}:{}),...(withBirthDate?{birthDate}:{})})});
      const data=await r.json();if(!r.ok)throw Error(data.error||"Could not save visibility.");
      setStatus(data);setNotice(data.public?"Your sporting profile is public.":"Your sporting profile is private.");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not save visibility.");}finally{setBusy(false);}
  }
  return <section className="pp-public-portrait" aria-label={t("Sporting profile visibility")}>
    <h3>{t("Who can see my profile?")}</h3>
    {!status?<p role="status">{t("Checking your profile visibility…")}</p>:!status.available?<p>{t("Profile visibility controls are not available yet.")}</p>:<>
      <p><strong>{status.public?t("Public"):t("Private")}</strong> — {status.public?t("Anyone with your profile link can see your sporting name and image."):t("Your standalone sporting profile is not visible to others.")}</p>
      <p className="pp-help">{t("Email, date of birth, residence and account details are never shown. Public profiles can show your image on verified results linked to your Passport. Existing independent result-photo permissions have a separate control.")}</p>
      <div className="pp-actions">
        {status.public?<><button type="button" className="pp-button pp-secondary" disabled={busy} onClick={()=>void update(false)}>{t("Make profile private")}</button>
          {status.url&&<Link className="pp-link" href={status.url}>{t("View my public profile")}</Link>}</>:
          !status.needsBirthDate&&<button type="button" className="pp-button pp-primary" disabled={busy||!status.eligible} onClick={()=>void update(true)}>{t("Make profile public")}</button>}
      </div>
      {status.needsBirthDate?<form onSubmit={e=>{e.preventDefault();void update(true,false,true);}}>
        <label>{t("Date of birth (private)")}<input type="date" required value={birthDate} onChange={e=>setBirthDate(e.target.value)}/></label>
        <p className="pp-help">{t("Confirm your adult date of birth to make your sporting profile public. It will not appear on your public profile.")}</p>
        <button className="pp-button pp-primary" type="submit" disabled={busy||!birthDate}>{t("Save date of birth and make public")}</button>
      </form>:!status.eligible&&<p className="pp-help">{t("Public profiles are available to verified adults. An adult date of birth and verified account are required.")}</p>}
      {status.public&&status.photoEligible&&version&&<div>
        <p>{status.photoPublic?t("Your current uploaded photo is shared on this profile and eligible linked results."):t("Your profile shows an illustration. You can share your current uploaded photo instead.")}</p>
        <button type="button" className="pp-button pp-secondary" disabled={busy} onClick={()=>void update(true,!status.photoPublic)}>
          {status.photoPublic?t("Hide profile photo"):t("Show my current photo")}</button>
        <p className="pp-help">{t("Others may save a shared photo. When replacing it, you can choose whether to share the new photo.")}</p>
      </div>}
      {notice&&<p role="status">{message(notice)}</p>}
    </>}
  </section>;
}


