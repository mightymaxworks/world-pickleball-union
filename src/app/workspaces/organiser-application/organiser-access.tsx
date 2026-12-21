"use client";

import { useState,type FormEvent } from "react";
import Link from "next/link";
import { residenceCountries } from "@/lib/passport/regions";

import {SPORTING_NOTICE,parseSignupVisibility} from "@/lib/passport/signup-visibility";

const blankProfile={givenName:"",familyName:"",country:"",locality:"",gender:"",adult:false,consent:false,birthDate:"",sportingPublic:true};

export default function OrganiserAccess(){
  const [step,setStep]=useState<"email"|"code"|"profile">("email");
  const [email,setEmail]=useState(""),[code,setCode]=useState("");
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
  const [profile,setProfile]=useState(blankProfile);
  const update=<K extends keyof typeof profile>(key:K,value:(typeof profile)[K])=>
    setProfile(old=>({...old,[key]:value}));

  async function sendCode(){
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/auth/request-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email.trim()})});
      if(!response.ok)throw Error("We couldn’t send a code. Check your email address and try again.");
      setCode("");setStep("code");
      setNotice("Check your inbox and spam folder. If a code was sent recently, use that code.");
    }catch(err){setError(err instanceof Error?err.message:"Couldn’t request a code. Try again shortly.");}
    finally{setBusy(false);}
  }

  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(step==="email"){await sendCode();return;}
    const sportingVisibility={notice:SPORTING_NOTICE,birthDate:profile.birthDate,public:profile.sportingPublic};
    if(step==="profile"&&!parseSignupVisibility(sportingVisibility)){setError("Enter a valid date of birth. You must be 18 or older.");return;}
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/auth/verify-code",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({email:email.trim(),code,flow:"organiser-application",...(step==="profile"?{...profile,sportingVisibility}:{})})});
      const result=await response.json();
      if(!response.ok)throw Error(response.status===400?
        "This code is incorrect or has expired. Check it or request another code.":
        "WPU sign-in is temporarily unavailable. Try again shortly.");
      if(result.profileRequired===true){
        if(step==="profile")setError("Check your account details and the two confirmation boxes.");
        else setStep("profile");
        return;
      }
      if(result.sessionCreated!==true)throw Error("Sign-in could not be completed. Try again.");
      window.location.replace("/workspaces/organiser-application");
    }catch(err){setError(err instanceof Error?err.message:"Sign-in could not be completed. Try again.");}
    finally{setBusy(false);}
  }

  return <section className="wpe-panel wpe-stack">
    <h2>{step==="email"?"Continue with email":step==="code"?"Check your email":"Finish creating your WPU account"}</h2>
    {step==="email"&&<p>Use the email on your WPU account. If you’re new, we’ll help you create one after you verify your email.</p>}
    {step==="profile"&&<p>Your email is verified. These details create your free WPU account before you submit your organiser application.</p>}
    <form className="wpe-form" onSubmit={e=>void submit(e)}>
      {step==="email"&&<label>Email address<input name="email" type="email" required disabled={busy} maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      {step==="code"&&<><p>Enter the six-digit code for <strong>{email.trim()}</strong>.</p>
        <label>Verification code<input required disabled={busy} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label></>}
      {step==="profile"&&<>
        <label>Given name(s)<input required maxLength={80} autoComplete="given-name" value={profile.givenName} onChange={e=>update("givenName",e.target.value)}/></label>
        <label>Family name (surname)<input maxLength={79} autoComplete="family-name" value={profile.familyName} onChange={e=>update("familyName",e.target.value)}/>
          <small className="wpe-public-field-note">Leave blank if you have only one name.</small></label>
        <label><span id="organiser-gender-label">Gender</span><select aria-labelledby="organiser-gender-label" required value={profile.gender} onChange={e=>update("gender",e.target.value)}><option value="">Select gender</option><option value="male">Male</option><option value="female">Female</option></select></label>
        <label><span id="organiser-country-label">Country of residence</span><select aria-labelledby="organiser-country-label" required autoComplete="country" value={profile.country} onChange={e=>update("country",e.target.value)}>
          <option value="">Select your country or territory</option>{residenceCountries.map(c=><option value={c.code} key={c.code}>{c.name}</option>)}</select></label>
        <label>City, town or locality<input required autoComplete="address-level2" maxLength={120} value={profile.locality} onChange={e=>update("locality",e.target.value)}/></label>
        <label>Date of birth (private)<input required type="date" autoComplete="bday" value={profile.birthDate} onChange={e=>update("birthDate",e.target.value)}/></label>
        <label>Sporting profile<select value={profile.sportingPublic?"public":"private"} onChange={e=>update("sportingPublic",e.target.value==="public")}><option value="public">Public (recommended)</option><option value="private">Private</option></select><small>Your sporting name and avatar are visible to anyone with your link when public. Email and birth date stay private. Change this in Passport.</small></label>
        <label className="wpe-check"><input required type="checkbox" checked={profile.adult} onChange={e=>update("adult",e.target.checked)}/> I confirm I am 18 years of age or older.</label>
        <label className="wpe-check"><input required type="checkbox" checked={profile.consent} onChange={e=>update("consent",e.target.checked)}/>
          <span>I agree to the <Link className="wpe-inline" href="/membership/terms" target="_blank" rel="noopener noreferrer">Terms of Membership</Link> and acknowledge the <Link className="wpe-inline" href="/membership/privacy" target="_blank" rel="noopener noreferrer">Privacy Notice</Link>.</span></label>
      </>}
      {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
      <div className="wpe-actions"><button className="wpe-button wpe-primary" disabled={busy}>{busy?"Please wait…":step==="email"?"Send verification code":step==="code"?"Verify and continue":"Create account and continue"}</button>
        {step!=="email"&&<><button className="wpe-button" type="button" disabled={busy} onClick={()=>void sendCode()}>Request another code</button>
          <button className="wpe-button" type="button" disabled={busy} onClick={()=>{setStep("email");setCode("");setError("");setNotice("");setProfile(blankProfile);}}>Change email</button></>}
      </div>
    </form>
  </section>;
}

