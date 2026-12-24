"use client";
import {usePassportLocale} from "./passport-locale";
import {useEffect,useState} from "react";
import type {PortraitConsentStatus} from "@/lib/passport/public-portrait-service";
export default function PublicPortraitConsent({version}:{version?:string}){
  const {t,message}=usePassportLocale();
  const [status,setStatus]=useState<PortraitConsentStatus>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  useEffect(()=>{const controller=new AbortController();fetch("/api/passport/public-portrait",{signal:controller.signal,cache:"no-store"}).then(r=>r.ok?r.json():undefined).then(s=>{if(!controller.signal.aborted)setStatus(s);}).catch(()=>{});return()=>controller.abort();},[version]);
  async function update(share:boolean){
    setBusy(true);setNotice("");
    try{const r=await fetch("/api/passport/public-portrait",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(share?{share,version}:{share})});const data=await r.json();if(!r.ok)throw Error(data.error||"Could not save photo sharing.");setStatus(data);setNotice(data.enabled?"Your current photo can appear on verified results linked to your Passport.":"Separate result-photo permission removed. Your public profile settings still apply.");}
    catch(e){setNotice(e instanceof Error?e.message:"Could not save photo sharing.");}finally{setBusy(false);}
  }
  if(!status?.available)return null;
  return <section className="pp-public-portrait" aria-label={t("Public result photo")}>
    <h3>{t("Public result photo")}</h3> <p className="pp-help">{t("Separate permission for photos on verified results even when your sporting profile is private. To manage your public profile photo, use Profile visibility.")}</p>
    <p><strong>{status.enabled?t("Sharing enabled"):t("No separate permission")}</strong> — {status.enabled?t("Your current photo may appear in verified results linked to your Passport, including eligible imported rosters."):t("The public profile setting still applies. You can allow results-only sharing here.")}</p>
    <p className="pp-help">{t("Verified adults can choose to display their current photo on public verified individual results that are linked to their Passport. An illustration remains where the identity cannot be verified. Anyone who sees it can save a copy. Replacing or removing the photo stops sharing; you can also turn it off here. This does not change your public profile visibility. Previously saved copies cannot be recalled.")}</p>
    {status.enabled?<button className="pp-button pp-secondary" type="button" disabled={busy} onClick={()=>void update(false)}>{t("Stop sharing photo")}</button>:status.eligible&&version?<button className="pp-button pp-primary" type="button" disabled={busy} onClick={()=>void update(true)}>{t("Allow current photo on public results")}</button>:<p className="pp-help">{t("A saved photo and verified adult birth date are required.")}</p>}
    {notice&&<p role="status">{message(notice)}</p>}
  </section>;
}


