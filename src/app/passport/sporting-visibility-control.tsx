"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import type {SportingVisibility} from "@/lib/passport/sporting-visibility";
export default function SportingVisibilityControl({version}:{version?:string}){
  const [status,setStatus]=useState<SportingVisibility>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  useEffect(()=>{const controller=new AbortController();
    fetch("/api/passport/sporting-visibility",{signal:controller.signal,cache:"no-store"}).then(r=>r.ok?r.json():undefined)
      .then(s=>{if(!controller.signal.aborted)setStatus(s??{available:false,eligible:false,public:false,photoEligible:false,photoPublic:false});}).catch(()=>{if(!controller.signal.aborted)setStatus({available:false,eligible:false,public:false,photoEligible:false,photoPublic:false});});
    return()=>controller.abort();
  },[version]);
  async function update(publicProfile:boolean,photo=false){
    if(busy)return;
    setBusy(true);setNotice("");
    try{const r=await fetch("/api/passport/sporting-visibility",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({public:publicProfile,...(photo&&version?{photoVersion:version}:{})})});
      const data=await r.json();if(!r.ok)throw Error(data.error||"Could not save visibility.");
      setStatus(data);setNotice(data.public?"Your sporting profile is public.":"Your sporting profile is private.");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not save visibility.");}finally{setBusy(false);}
  }
  return <section className="pp-public-portrait" aria-label="Sporting profile visibility">
    <h3>Who can see my profile?</h3>
    {!status?<p role="status">Checking your profile visibility…</p>:!status.available?<p>Profile visibility controls are not available yet.</p>:<>
      <p><strong>{status.public?"Public":"Private"}</strong> — {status.public?"Anyone with your profile link can see your sporting name and image.":"Your standalone sporting profile is not visible to others."}</p>
      <p className="pp-help">Email, date of birth, residence and account details are never shown. Existing tournament results and photo sharing are managed separately.</p>
      <div className="pp-actions">
        {status.public?<><button type="button" className="pp-button pp-secondary" disabled={busy} onClick={()=>void update(false)}>Make profile private</button>
          {status.url&&<Link className="pp-link" href={status.url}>View my public profile</Link>}</>:
          <button type="button" className="pp-button pp-primary" disabled={busy||!status.eligible} onClick={()=>void update(true)}>Make profile public</button>}
      </div>
      {!status.eligible&&<p className="pp-help">Public profiles are available to verified adults. An adult date of birth and verified account are required.</p>}
      {status.public&&status.photoEligible&&version&&<div>
        <p>{status.photoPublic?"Your current uploaded photo is shared on this profile.":"Your profile shows an illustration. You can share your current uploaded photo instead."}</p>
        <button type="button" className="pp-button pp-secondary" disabled={busy} onClick={()=>void update(true,!status.photoPublic)}>
          {status.photoPublic?"Hide profile photo":"Show my current photo"}</button>
        <p className="pp-help">Others may save a shared photo. Replacing it stops sharing until you choose again.</p>
      </div>}
      {notice&&<p role="status">{notice}</p>}
    </>}
  </section>;
}

