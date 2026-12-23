"use client";
import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { residenceCountries as countries } from "@/lib/passport/regions";
import {SPORTING_NOTICE,parseSignupVisibility} from "@/lib/passport/signup-visibility";
import {usePublicLocale} from "@/app/event-studio/public-locale";
import {RoleLanguage} from "@/app/event-studio/role-locale";
import {publicResidenceName,publicLocality} from "@/lib/waypoint/public-messages";
import "./membership.css";

const localities:Record<string,string[]>={BT:["Thimphu","Paro","Punakha","Phuentsholing","Gelephu","Trongsa","Trashigang","Samdrup Jongkhar"],SG:["Singapore"],CN:["Beijing","Shanghai","Guangzhou","Shenzhen","Chengdu","Hangzhou","Hohhot"],MY:["Kuala Lumpur","Johor Bahru","George Town","Ipoh","Kuching","Kota Kinabalu"]};
export default function MembershipForm({ federation, eventStudio, studioPath="/event-studio", entryPath, passportClaim=false, showLocale=false, initialMode }: { federation: string | null; eventStudio: boolean; studioPath?: string; entryPath: string|null; passportClaim?:boolean; showLocale?:boolean; initialMode: "register" | "login" }) {
 const {locale,t}=usePublicLocale();
 const [mode,setMode]=useState(initialMode);
 const [step,setStep]=useState<"details"|"code">("details");
 const [email,setEmail]=useState(""); const [givenName,setGivenName]=useState(""); const [familyName,setFamilyName]=useState(""); const [city,setCity]=useState(""); const [other,setOther]=useState("");
 const [gender,setGender]=useState("");
 const [country,setCountry]=useState(""); const [consent,setConsent]=useState(false); const [adult,setAdult]=useState(false);
 const [birthDate,setBirthDate]=useState(""),[sportingPublic,setSportingPublic]=useState(true);
 const sportingVisibility={notice:SPORTING_NOTICE,birthDate,public:sportingPublic};
 const [code,setCode]=useState(""); const [busy,setBusy]=useState(false);
 const [error,setError]=useState(""); const [notice,setNotice]=useState("");
 async function requestCode() {
  setBusy(true);setError("");setNotice("");
  try {
   const r=await fetch("/api/auth/request-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});
   if(!r.ok) throw Error("Unable to request a code. Please try again later.");
   setStep("code");setNotice("If eligible, a code will arrive by email. Check your spam folder.");
  } catch(e){setError(e instanceof Error?e.message:"Please try again.");} finally{setBusy(false);}
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(step==="details"){if(mode==="register"&&!parseSignupVisibility(sportingVisibility)){setError("Enter a valid date of birth. You must be 18 or older.");return;}await requestCode();return;}
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/auth/verify-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,code,...(mode==="register"?{givenName,familyName,gender:gender||null,country,locality:city==="other"?other:city,consent,adult,sportingVisibility}:{})})});
   if(!r.ok)throw Error("Verification unsuccessful. Check your code or request a new one. New members must register first.");
   window.location.assign(federation ? "/federations/" + federation : eventStudio ? studioPath : passportClaim ? "/passport/claim" : entryPath ?? "/passport");
  }catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}
 }
 return <main className="membership-shell" lang={locale}><section className="membership-intro">
 <Image src="/brand/wpu-logo-approved.png" alt={t("World Pickleball Union")} width={210} height={70} style={{objectFit:"contain"}}/>
 {showLocale&&<div className="membership-language"><RoleLanguage/></div>}
 <p className="membership-kicker">{t("ONE GLOBAL IDENTITY")}</p><h1>{t("Your game. Your world.")}</h1><p>{t(eventStudio?"Create your free WPU account or sign in to continue to Event Studio. Organiser access is needed to manage tournaments.":"Your WPU Passport connects your sporting journey, memberships and future competition records.")}</p><Link className="membership-back" href={federation ? "/federations/" + federation : eventStudio ? studioPath : passportClaim ? "/passport/claim" : entryPath ?? "/get-involved"}>← {t(federation ? "Back to your federation" : eventStudio ? "Back to Event Studio" : passportClaim ? "Back to result claim" : entryPath==="/event-studio/official" ? "Back to My matches" : (entryPath==="/passport/entries"||entryPath?.startsWith("/passport/entries?")) ? "Back to My entries" : entryPath?.startsWith("/event-studio/team?") ? "Back to My team" : entryPath==="/workspaces" ? "Back to Workspaces" : entryPath==="/events/submit" ? "Back to community event submission" : entryPath?.startsWith("/officiating") ? "Back to officiating" : entryPath ? "Back to tournament entry" : "Join WPU options")}</Link></section>
 <section className="membership-panel"><h2>{t(step==="code"?"Check your email":mode==="register"?"Create your account":"Sign in")}</h2>
 <form onSubmit={submit}>
 {step==="details"?<>
 {mode==="register"&&<><label>{t("Given name(s)")}<input required maxLength={80} autoComplete="given-name" value={givenName} onChange={e=>setGivenName(e.target.value)}/></label><label>{t("Family name (surname)")}<input maxLength={79} autoComplete="family-name" value={familyName} onChange={e=>setFamilyName(e.target.value)}/><small>{t("Leave blank if you have only one name.")}</small></label><label>{t("Gender")}<select required value={gender} onChange={e=>setGender(e.target.value)}><option value="">{t("Select gender")}</option><option value="male">{t("Male")}</option><option value="female">{t("Female")}</option></select></label><label>{t("Country of residence")}<select required autoComplete="country" value={country} onChange={e=>{setCountry(e.target.value);setCity("");setOther("");}}><option value="">{t("Select your country or territory")}</option>{countries.map(c=><option key={c.code} value={c.code}>{publicResidenceName(locale,c.code,c.name)}</option>)}</select></label>{country&&<><label>{t("City / town / locality")}<select required value={city} onChange={e=>{setCity(e.target.value);setOther("");}}><option value="">{t("Select your locality")}</option>{(localities[country]||[]).map(x=><option key={x} value={x}>{publicLocality(locale,x)}</option>)}<option value="other">{t("Other — enter manually")}</option></select></label>{city==="other"&&<label>{t("Enter your city, town or village")}<input required maxLength={120} autoComplete="address-level2" value={other} onChange={e=>setOther(e.target.value)}/></label>}</>}</>}
 <label>{t("Email address")}<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 {mode==="register"&&<>
 <label>{t("Date of birth (private)")}<input required type="date" autoComplete="bday" value={birthDate} onChange={e=>setBirthDate(e.target.value)}/></label>
 <label>{t("Sporting profile")}<select value={sportingPublic?"public":"private"} onChange={e=>setSportingPublic(e.target.value==="public")}><option value="public">{t("Public (recommended)")}</option><option value="private">{t("Private")}</option></select><small>{t("Public shows your sporting name and avatar to anyone with your profile link. Email and birth date stay private. You can change this in Passport.")}</small></label>
 </>}
 {mode==="register"&&<label className="membership-consent"><input type="checkbox" required checked={adult} onChange={e=>setAdult(e.target.checked)}/> {t("I confirm that I am 18 years of age or older.")}</label>}
 {mode==="register"&&<label className="membership-consent"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/> <span>{t("I agree to the ")}<a href="/membership/terms" target="_blank" rel="noopener noreferrer">{t("Terms of Membership")}</a>{t(" and acknowledge the ")}<a href="/membership/privacy" target="_blank" rel="noopener noreferrer">{t("Privacy Notice")}</a>{locale==="zh-Hans"?"。":"."}</span></label>}
 </>:<><p>{locale==="zh-Hans"?`请输入发送至 ${email} 的六位验证码。`:`Enter the six-digit code sent to ${email}.`}</p><label>{t("Verification code")}<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label></>}
 {error&&<p role="alert">{t(error)}</p>}{notice&&<p role="status">{t(notice)}</p>}
 <button disabled={busy} type="submit">{t(busy?"Please wait…":step==="code"?"Verify and continue":"Continue")}</button>
 </form>
 {step==="code"?<><button className="membership-secondary" disabled={busy} onClick={()=>void requestCode()}>{t("Request another code")}</button><button className="membership-secondary" disabled={busy} onClick={()=>{setStep("details");setCode("");setError("");setNotice("");}}>{t("Change email")}</button></>:<button className="membership-secondary" disabled={busy} onClick={()=>{setMode(mode==="register"?"login":"register");setError("");}}>{t(mode==="register"?"Already a member? Sign in":"New to WPU? Register")}</button>}
 </section></main>;
}

